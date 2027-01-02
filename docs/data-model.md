# Data model

All tables live in `lib/db/schema.ts`; migrations live in `drizzle/`. Run `npm run db:generate` after schema changes and `npm run db:migrate` to apply them.

## Tables

### `users`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `username` | text | unique, login identifier |
| `email` | text | unique, stored for future notifications |
| `display_name` | text | shown in the UI; falls back to the username |
| `role` | text | `admin` or `user` |
| `password_hash` | text | `scrypt:salt:hash` |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

### `password_reset_tokens`

Single-use password reset links. The raw token is only placed in the email; the database stores its SHA-256 hash. Tokens expire after one hour and are deleted when used or superseded.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `user_id` | uuid | references `users`, deleted with the account |
| `token_hash` | text | unique SHA-256 of the emailed token |
| `created_at` | timestamptz | also used for a 60-second request cooldown |
| `expires_at` | timestamptz | one hour after creation |
| `used_at` | timestamptz | null until successfully reset |

### `invites`

Single-use invitations created by an admin. The token is random and expires after seven days; a signed-out visitor opens `/invite/<token>` to choose a username and password.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `token` | text | unique, used in the invite URL |
| `email` | text | optional; prefills and locks the email field |
| `role` | text | `admin` or `user` |
| `created_by` | uuid | references `users`, set to null when the admin is deleted |
| `created_at`, `expires_at`, `used_at` | timestamptz | |
| `used_by` | uuid | references `users`, set when accepted |

### `login_attempts`

Failed sign-in counters keyed by a hash of the client address. Five failures block that key for fifteen minutes; a successful sign-in deletes the row. The table is disposable operational state, not user data.

### `jobs`

Durable background work. See [jobs.md](jobs.md) for the lifecycle, handlers and worker configuration.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `type` | text | job kind, e.g. `lidarr.request-album` |
| `payload` | jsonb | handler-specific data, including the owning user |
| `dedupe_key` | text | optional; blocks duplicate pending/running work |
| `status` | text | `pending`, `running`, `succeeded` or `failed` |
| `priority` | integer | higher values are claimed first |
| `run_at` | timestamptz | earliest claim time; moved forward by retry backoff |
| `attempts`, `max_attempts` | integer | claim count and retry budget (default 5) |
| `locked_at`, `locked_by` | timestamptz, text | lease held by a running worker |
| `last_error` | text | most recent failure message |
| `created_at`, `updated_at`, `completed_at` | timestamptz | audit timestamps |

A partial unique index on `(type, dedupe_key)` covers pending and running rows. The claim index covers `(status, run_at)`. Succeeded rows are pruned after seven days and failed rows after thirty.

### `email_log`

Delivery history for email notifications. The unique index makes digest runs and repeat alerts idempotent.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `user_id` | uuid | references `users`, deleted with the account |
| `kind` | text | `digest`, `new-release` or `delivery` |
| `dedupe_key` | text | UTC date or release-group mbid |
| `sent_at` | timestamptz | when the item was included in a delivered email |

See [notifications.md](notifications.md) for scheduling and preferences.

### `albums`

One row per MusicBrainz release group; pressings collapse into one album.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `mbid` | text | unique MusicBrainz release-group id; `null` for custom entries |
| `title`, `artist` | text | display metadata |
| `artist_mbid` | text | used by the artist page and future integrations |
| `year` | integer | first release year |
| `primary_type` | text | e.g. Album, EP |
| `genres` | text[] | manual-first; auto-fill is optional |
| `cover_url` | text | Cover Art Archive URL |
| `label` | text | Release label, fetched by the enrichment job |
| `catalog_number` | text | Release catalog number, when listed |
| `artwork_credit` | text | Artwork/design/photography credits, when listed |
| `credits_fetched_at` | timestamptz | When sleeve details were last enriched |
| `tracklist` | jsonb | `null` until fetched, then cached |
| `tracklist_fetched_at` | timestamptz | |
| `fetched_at` | timestamptz | when metadata was cached |

### `album_art`

Uploaded artwork, one row per album. Keeping the bytes in Postgres means backups include custom artwork.

| Column | Type | Notes |
| --- | --- | --- |
| `album_id` | uuid | primary key, references `albums` with cascade delete |
| `content_type` | text | `image/png`, `image/jpeg` or `image/webp` |
| `data` | bytea | validated image bytes, up to 5 MB |
| `updated_at` | timestamptz | |

When uploaded art is active, `albums.cover_url` points at `/api/album-art/<album_id>?v=<timestamp>`. Choosing a Cover Art Archive alternative or restoring MusicBrainz art deletes the uploaded row.

### `album_integration_status`

Cached completeness check per user, album and integration (`lidarr` or `subsonic`). `status` is `ok`, `missing` or `error`; `detail` holds a short failure reason. The primary key is `(user_id, album_id, integration)`.

### `entries`

One row per user/album pair, enforced by `entries_user_album_unique`.

| Column | Type | Notes |
| --- | --- | --- |
| `status` | text | `want` or `listened` |
| `rating` | numeric(2,1) | see rating tiers |
| `rated_on` | date | calendar date rated/listened; required when rated, `null` for Listen Later |
| `review` | text | up to 4000 characters |
| `favourite_tracks` | jsonb | up to three `{ title, position }` |
| `created_at` | timestamptz | when the album was added to the journal; shown as **Date Added** |
| `updated_at` | timestamptz | when the entry was last edited; shown as **Last Updated** |

`status`, `rating` and `rated_on` are consistent by construction and by `entries_status_rating_check`: Listen Later (`want`) entries have no rating or rated date, and listened entries always have both. The entry form derives the status from the rating. Sorting by Date Rated completely excludes Listen Later entries.

### Rating tiers

| Value | Meaning | Display |
| --- | --- | --- |
| `0.5`–`5.0` | stars, half-star steps | filled stars |
| `6.0` | Loved | five stars plus pink heart |
| `7.0` | Desert Island Disk | five stars plus gold island badge |

A check constraint allows only these values. A Postgres trigger enforces a maximum of five Desert Island Disks per user. Unrated entries sort as zero in rating order but keep `rating = null` and `rated_on = null`.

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
| `home_full_width` | boolean | whether My TrackRecord uses the full screen width, including the Desert Island Disks callout |
| `release_threshold` | text | `3`, `4`, `5`, `loved`, or `island` |
| `new_release_window_months` | integer | how far back New Releases look; 1–60, default `12` |
| `recommendation_min_listens` | integer | 1–10 scrobbles before a ListenBrainz album is suggested; default `3` |
| `listenbrainz_username`, `listenbrainz_token` | text | integration credentials |
| `lidarr_url`, `lidarr_api_key` | text | integration credentials |
| `subsonic_url`, `subsonic_username`, `subsonic_password` | text | integration credentials |
| `subsonic_sync_mode` | text | `off`, `ratings`, or `ratings-favourites`; default `off` |
| `subsonic_listen_later_playlist` | boolean | keep a `Listen Later` playlist on the music server; default `false` |
| `email_notifications` | text | `off`, `daily`, or `weekly`; default `off` |
| `updated_at` | timestamptz | |

Credentials stay server-side and are never sent to the browser. Email preferences apply only when SMTP is configured; see [notifications.md](notifications.md).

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

## Account bootstrap

The first admin is created from the browser. When the `users` table is empty, `/login` shows a **Create admin account** form; a public server action takes a transaction-level advisory lock, rechecks that the table is still empty, creates the row with role `admin`, and signs the user in. Once any user exists, the form is replaced by normal sign-in.

Existing installations need no action: the setup screen never appears once users exist. Password resets are requested from **Forgot password?** on the sign-in page and delivered by email using a single-use token in `password_reset_tokens` that expires after one hour.

After setup, accounts are managed in **Admin**. Admins can create users with a password, issue single-use invite links that expire after seven days, promote or demote roles, and delete accounts. Everyone can change their own display name, email and password in Settings. The last admin cannot be demoted or deleted.

Deleting a user cascades through their entries, tags, collection items, settings, discovery snapshots and dismissed suggestions. Clearing journal data removes entries, tags, collection items and discovery state but keeps the account and its integration settings.

## Migration workflow

```bash
npm run db:generate   # create SQL from schema changes
npm run db:migrate    # apply pending migrations
```

The Docker `migrate` service applies migrations before the app starts. Keep migrations additive: add columns as nullable or with defaults, backfill, then tighten constraints in a later migration.
