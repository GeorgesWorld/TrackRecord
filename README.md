# TrackRecord

Your music journal: a self-hosted Letterboxd/Goodreads for music. (Disclaimer: Vibecoded ðŸ¤–)

Current release: **v1.1.1 (beta)**.

Use TrackRecord to rate the albums you love (or don't), keep a journal of what you have listened to, track your vinyl collection, and revisit your favourite cover art in a clean, minimal UI.

## Current Features

- **My TrackRecord** home library with rating, recently-rated and Listen Later presets, tag filters, in-library search, gallery/list/table views and a gold Desert Island Disk callout in Gallery.
- **Track a Record** search with MusicBrainz results, mixed artist/album results ordered by relevance, artist discography pop-outs and direct tracking.
- **Artist pages** for your tracked albums, with a collapsible callout listing full-length albums by that artist that are not yet in your TrackRecord.
- Ratings from half a star to five stars, plus **Loved** and **Desert Island Disk** tiers with pink and gold accents.
- Reviews, listened dates with a custom calendar, up to three favourite tracks, and tags.
- Album pages with cover art, tracklist, genres, streaming search links for YouTube, Spotify and Apple Music, a field-by-field MusicBrainz refresh preview, a Subsonic/Navidrome check that links to the album when your music server has it, and automatic Lidarr requests when an album is first tracked.
- **In Vinyl Collection** and **Vinyl Wanted** tracking.
- **Settings** for Light/Dark/Auto appearance, the default home view, the new-release threshold and window, ListenBrainz recommendation tuning, and ListenBrainz, Lidarr and Subsonic credentials. Each integration has its own **Test and save** button that validates the credentials before storing them. New albums sync automatically to Lidarr when first tracked, a manual **Look for albums in Lidarr** action bulk-requests the library or a chosen filter, and Subsonic can sync album ratings and favourite tracks on save or via **Sync now**.
- **CSV import and export** for albums and entries, with a documented format, downloadable template and a full-library export.
- ListenBrainz recommendations and New Releases from artists you rate highly, shown on the Track a Record page and refreshed in the background and on a schedule so the page stays fast.

## Planned Features

- Record Wall: an interactive full-screen album cover grid with hover navigation and ambient rotation.
- Discogs collection import, scrobble history backfill, and statistics.
- Account management, encrypted credentials at rest, and multi-user profiles.
- Live wallpaper and printable exports, plus standalone streamer shells.
- Social features: profiles, follows and comments.
## Docker Install

Requires Docker with Compose v2.

```bash
cp .env.example .env
# set SESSION_SECRET (32+ chars) and APP_EMAIL, then generate a password hash:
docker run --rm -v "$PWD":/app -w /app node:22-alpine node scripts/auth-hash.mjs "your password"
# paste the output into APP_PASSWORD_HASH in .env
docker compose up -d --build
```

The app runs at <http://localhost:3000>. The database lives in the `db_data` volume and migrations are applied by the `migrate` service before the app starts. Postgres is published on `127.0.0.1` only; set a strong `POSTGRES_PASSWORD` in `.env` if you change that binding.

On the first sign-in the single account is created from `APP_USERNAME`, `APP_EMAIL` and `APP_PASSWORD_HASH`. Changing the hash in `.env` and signing in again rotates the password.

Check it is alive at <http://localhost:3000/api/health>.

## Local Development

Requires Node 22+ and Postgres 16 (the compose `db` service is fine).

```bash
npm install
cp .env.example .env
npm run auth:hash -- "your password"
# paste the output into APP_PASSWORD_HASH in .env
npm run db:migrate
npm run dev
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run db:generate` | generate a migration from schema changes |
| `npm run db:migrate` | apply pending migrations |
| `npm run db:studio` | Drizzle Studio |
| `npm run auth:hash` | generate an `APP_PASSWORD_HASH` value |

## Authentication

TrackRecord is single-user. Passwords are hashed with `scrypt` from `node:crypto` and stored as `scrypt:salt:hash`; the browser holds an encrypted, HTTP-only session cookie managed by `iron-session`. `proxy.ts` (Next 16's renamed middleware) protects the app pages and API routes, and the Server Functions check the session again before writing.

The colon separator keeps the hash safe in `.env` files and Docker Compose, where `$` means variable interpolation. To rotate the password, generate a new hash with `npm run auth:hash`, update `.env`, and sign in once; the stored hash is refreshed automatically.

The email address from `APP_EMAIL` is stored for future notifications, but nothing is sent in v1. Sessions last 30 days and are ended with the **Log out** control in the hamburger menu.

Cookies are `Secure` in production, which works on `localhost`. If you serve the app over plain HTTP on a LAN address, set `SESSION_COOKIE_SECURE=false` in `.env`.

## Theme

TrackRecord uses a monochrome palette built on `#242424` (ink) and `#f6f5ef` (cream), with pink for Loved and gold for Desert Island Disks. Use the Light/Dark/Auto control in the hamburger menu or in Settings; Auto follows the operating system. The choice is stored in this browser and applied before first paint.

## Documentation

- [docs/architecture.md](docs/architecture.md) â€” stack, routes and request flow
- [docs/data-model.md](docs/data-model.md) â€” tables, rating tiers and seeding
- [docs/terminology.md](docs/terminology.md) â€” canonical user-facing language
- [docs/integrations.md](docs/integrations.md) â€” MusicBrainz, ListenBrainz, Lidarr, Subsonic and streaming links
- [docs/csv-import.md](docs/csv-import.md) â€” CSV format and import behaviour
- [docs/roadmap.md](docs/roadmap.md) â€” done, next and later work
- [CHANGELOG.md](CHANGELOG.md) â€” release history

## Brand

The site header uses the tag-free TrackRecord wordmark, tinted to the active theme via a CSS mask (`public/brand/wordmark.png`). Source exports live in `assets/`. The favicon and Apple touch icon are generated from `assets/favicon.png` into `app/icon.png` and `app/apple-icon.png`. Headings use Baloo 2 and body/UI text uses Quicksand, with system fallbacks.

## Status

- **Milestone 1 (foundation):** Next.js scaffold, art-first theme, database schema, Docker Compose and health check.
- **Milestone 2 (metadata):** MusicBrainz search with a 1 req/sec queue and retries, `/api/search`, album caching via `/api/albums`, cover art with an initials fallback, and the `/search` page.
- **Milestone 3 (entries):** album pages, track/edit/delete entries, half-star ratings plus Loved and Desert Island tiers, review, listened date, up to three favourite tracks, tags, and the vinyl collection tracker.
- **Milestone 4 (library):** the home grid with filters for listened / Listen Later / Loved / Desert Island Disk / In Vinyl Collection / Vinyl Wanted, tag filtering, sorting and a Desert Island counter.
- **Milestone 5 (metadata tools):** genre chip editor with MusicBrainz and in-journal auto-fill, on-demand tracklist fetching, refresh-from-MusicBrainz, and favourite-track suggestions.
- **Milestone 6 (auth):** single-user password sign-in with scrypt hashing and encrypted session cookies, a `proxy.ts` guard for pages and APIs, and the `npm run auth:hash` helper.
- **Milestone 7 (identity):** monochrome palette, Light/Dark/Auto theme, wordmark, favicon, Baloo 2 headings and Quicksand UI text.
- **Milestone 8 (navigation and language):** hamburger navigation, My TrackRecord presets, Desert Island callout, terminology cleanup and pink/gold rating accents.
- **Milestone 9 (journal workflow):** in-library search, artist pages, rating timestamps, custom date picker, streaming links and album section order.
- **Milestone 10 (settings):** account settings table and forms, default home view, release threshold, Light/Dark/Auto appearance and integration credentials.
- **Milestone 11 (discovery):** ListenBrainz recommendations and New Releases on the Track a Record page.
- **Milestone 12 (CSV import):** documented CSV upload with MusicBrainz matching and a downloadable template.
- **Milestone 13 (metadata review):** MusicBrainz refresh shows a field-by-field diff and only replaces the fields you confirm.
- **Milestone 14 (Lidarr):** automatic requests when an album's first entry is saved, unmonitored artist creation and duplicate detection; per-album manual requests were removed in favour of Settings actions.
- **Milestone 15 (Lidarr settings):** Test and save validates credentials before storing them, Look for albums in Lidarr bulk-requests the library or a chosen filter, and new albums sync automatically when first tracked.
- **Milestone 16 (music server):** album pages check a configured Subsonic-compatible server and link to the album when it is present.
- **Milestone 17 (background discovery):** ListenBrainz recommendations and New Releases are stored per user, refreshed after the response, and kept warm by a scheduled refresh.
- **Milestone 18 (recommendation tuning):** one-click hiding with restore in Settings, a configurable minimum scrobble count, and a configurable New Releases window (default 12 months).
- **Milestone 19 (scheduled discovery):** an in-process timer keeps stored suggestions warm between visits.
- **Milestone 20 (Subsonic sync):** optional album-rating sync and favourite-track starring to a Subsonic/Navidrome server, with automatic sync on entry changes and a manual **Sync now** action.