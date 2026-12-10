# Data model

All tables live in `lib/db/schema.ts`; migrations live in `drizzle/`. Run `npm run db:generate` after schema changes and `npm run db:migrate` to apply them.

## Tables

### `users`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `username` | text | unique, login identifier |
| `email` | text | unique, stored for future notifications |
| `password_hash` | text | `scrypt:salt:hash` |
| `created_at` | timestamptz | |

### `albums`

One row per MusicBrainz release group; pressings collapse into one album.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `mbid` | text | unique MusicBrainz release-group id |
| `title`, `artist` | text | display metadata |
| `artist_mbid` | text | used by the artist page and future integrations |
| `year` | integer | first release year |
| `primary_type` | text | e.g. Album, EP |
| `genres` | text[] | manual-first; auto-fill is optional |
| `cover_url` | text | Cover Art Archive URL |
| `tracklist` | jsonb | `null` until fetched on demand |
| `tracklist_fetched_at` | timestamptz | |
| `fetched_at` | timestamptz | when metadata was cached |

### `entries`

One row per user/album pair, enforced by `entries_user_album_unique`.

| Column | Type | Notes |
| --- | --- | --- |
| `status` | text | `want` or `listened` |
| `rating` | numeric(2,1) | see rating tiers |
| `review` | text | up to 4000 characters |
| `listened_on` | date | optional, user-editable |
| `favourite_tracks` | jsonb | up to three `{ title, position }` |
| `rated_at` | timestamptz | when the rating last changed; `null` when unrated |
| `created_at` | timestamptz | when the album was added to the journal |
| `updated_at` | timestamptz | when the entry was last edited |

### Rating tiers

| Value | Meaning | Display |
| --- | --- | --- |
| `0.5`–`5.0` | stars, half-star steps | filled stars |
| `6.0` | Loved | five stars plus pink heart |
| `7.0` | Desert Island Disk | five stars plus gold island badge |

A check constraint allows only these values. A Postgres trigger enforces a maximum of five Desert Island Disks per user. Unrated entries sort as zero in rating order but keep `rating = null` and `rated_at = null`.

### `collection_items`

Physical collection membership, independent of listening status. One row per user/album pair.

| Column | Type | Notes |
| --- | --- | --- |
| `status` | text | `owned` or `wanted` |
| `format` | text | defaults to `vinyl` |

Display labels live in `lib/collection.ts`: `owned` → **In Vinyl Collection**, `wanted` → **Vinyl Wanted**. The database keeps the short values so the labels can change without migrations.

### `tags` and `entry_tags`

Free-form tags are scoped to the user, normalised for case-insensitive uniqueness, and limited to ten per entry by the Server Action.

### `app_settings`

Single row per user, created lazily. Stores preferences that are account-level rather than device-local:

| Column | Type | Notes |
| --- | --- | --- |
| `user_id` | uuid | primary key, references `users` |
| `home_view` | text | `rating`, `recent`, or `listen-later` |
| `release_threshold` | text | `3`, `4`, `5`, `loved`, or `island` |
| `new_release_window_months` | integer | how far back New Releases look; 1–60, default `12` |
| `recommendation_min_listens` | integer | 1–10 scrobbles before a ListenBrainz album is suggested; default `3` |
| `listenbrainz_username`, `listenbrainz_token` | text | integration credentials |
| `lidarr_url`, `lidarr_api_key` | text | integration credentials |
| `subsonic_url`, `subsonic_username`, `subsonic_password` | text | integration credentials |
| `subsonic_sync_mode` | text | `off`, `ratings`, or `ratings-favourites`; default `off` |
| `updated_at` | timestamptz | |

Credentials stay server-side and are never sent to the browser.

### `discovery_snapshots`

One row per user holding the last ListenBrainz and new-release results, so Track a Record renders from Postgres instead of waiting on the network.

| Column | Type | Notes |
| --- | --- | --- |
| `user_id` | uuid | primary key, references `users` |
| `payload` | jsonb | recommendations, releases and notices |
| `refreshed_at` | timestamptz | null until the first successful refresh |
| `refreshing_since` | timestamptz | claim for the running refresh; cleared when it ends |

A refresh is claimed with a conditional update on `refreshing_since`, so repeated page loads and multiple app instances cannot start duplicates. Claims older than five minutes are treated as abandoned, which recovers from a crash or restart mid-refresh.

### `dismissed_suggestions`

Release groups the user has hidden from the Track a Record suggestions. One row per user/release group; both recommendations and new releases honour it.

| Column | Type | Notes |
| --- | --- | --- |
| `user_id` | uuid | references `users`, part of the primary key |
| `mbid` | text | MusicBrainz release-group id, part of the primary key |
| `dismissed_at` | timestamptz | when the suggestion was hidden |

Rows are filtered at read time, so restoring a hidden suggestion brings it back without waiting for a new discovery refresh.

## Account seeding

`ensureSeedUser()` reads `APP_USERNAME`, `APP_EMAIL`, and `APP_PASSWORD_HASH` on each sign-in. It creates the account when missing and synchronises the email and password hash when the environment values change; that is how password rotation works without a database client.

Because of this, in-app account editing is deliberately deferred: any email or password change made in Settings would be overwritten on the next sign-in. Account management needs a seeding strategy first (bootstrap-only or change-detected), tracked in [roadmap.md](roadmap.md).

## Migration workflow

```bash
npm run db:generate   # create SQL from schema changes
npm run db:migrate    # apply pending migrations
```

The Docker `migrate` service applies migrations before the app starts. Keep migrations additive: add columns as nullable or with defaults, backfill, then tighten constraints in a later migration.
