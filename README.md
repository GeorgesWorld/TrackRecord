# TrackRecord

Your music journal: a self-hosted Letterboxd/Goodreads for music. (Disclaimer: Vibecoded 🤖)

Current release: **v2.5.0**.

Use TrackRecord to rate the albums you love (or don't), keep a journal of what you have listened to, track your vinyl collection, and revisit your favourite cover art in a clean, minimal UI.

## Current Features

- **My TrackRecord** home library with rating, recently-rated and Listen Later presets, in-library search, A–Z/artist/rating/year sorting, gallery/list/table views and a gold Desert Island Disk callout in Gallery.
- **Track a Record** search with MusicBrainz results, mixed artist/album results ordered by relevance, artist discography pop-outs and direct tracking.
- **Artist pages** for your tracked albums, with a collapsible callout listing full-length albums by that artist that are not yet in your TrackRecord.
- Ratings from half a star to five stars, plus **Loved** and **Desert Island Disk** tiers with pink and gold accents.
- Reviews, a required rated date with a custom calendar, up to three favourite tracks, and tags. Table view shows Date Rated, Date Added, Last Updated and Vinyl Collection, with toggleable columns.
- Album pages with locally proxied and resized cover art, tracklist, genres with autocomplete from your existing genres, streaming search links for YouTube, Spotify and Apple Music, a field-by-field MusicBrainz refresh preview, a Subsonic/Navidrome check that links to the album when your music server has it, and automatic Lidarr requests when an album is first tracked.
- **Custom entries** for albums not on MusicBrainz, created from scratch or with uploadable artwork. Any album's art can be replaced with an upload or chosen from Cover Art Archive alternatives.
- **In Vinyl Collection** and **Vinyl Wanted** tracking.
- **Settings** for Light/Dark/Auto appearance, the default home view, full-width My TrackRecord, the new-release threshold and window, ListenBrainz recommendation tuning, and ListenBrainz, Lidarr and Subsonic credentials. Each integration has its own **Test and save** button that validates the credentials before storing them. Lidarr and Subsonic show small library-completeness summaries with a refresh action. New albums sync automatically to Lidarr when first tracked, a manual **Look for albums in Lidarr** action bulk-requests the library or a chosen filter, and Subsonic can sync album ratings and favourite tracks on save or via **Sync now**. Lidarr and Subsonic/Navidrome are admin-only: regular users do not see their settings or the album-page music-server link.
- **CSV import and export** for albums and entries, including pipe-separated genres, with a documented format, downloadable template and a full-library export.
- ListenBrainz recommendations and New Releases from artists you rate highly, shown on the Track a Record page and refreshed in the background and on a schedule so the page stays fast.
- **Durable background jobs:** Lidarr requests, Subsonic syncs and discovery refreshes run through a Postgres-backed worker with retries, deduplication and failed-job retry in Admin.
- **Email notifications:** optional daily or weekly new-release digests from artists you rate highly, with one-click unsubscribe.
- **Listen Later playlist:** optional Subsonic/Navidrome playlist kept in album order and rebuilt whenever the Listen Later list changes.
- **Record Wall:** a full-screen, edge-to-edge artwork grid with quiet bottom controls, fullscreen, tile zoom, mouse/touch panning, the same filters and sorting as My TrackRecord, a first-run tutorial and a pinnable control bar. Click a cover to flip it into a paper back-cover sleeve with the tracklist, favourite-track hearts, your rating, notes, release label and credits, streaming links and a barcode; flip again for a close-up of the front artwork. **Picture Frame** keeps a suitable fixed, best-fit or borderless grid on screen and turns over one unique cover every 10–60 seconds.
- **Multi-user accounts** with admin and user roles. The first admin is created in the browser on first run; additional accounts come from **Admin → Accounts** or from single-use invite links that expire after seven days. Forgot password sends a single-use reset link by email.
- **Account management** for every user: display name, email, password change, clear journal data, or delete the account after typing `DELETE`.
- **Admin page** with database health, account administration, pending invitations, and scheduled `pg_dump` backups that can be downloaded or restored from the command line.

## Planned Features

- Record Wall poster and print exports.
- Discogs collection import, scrobble history backfill, and statistics.
- Public profiles and social features.
- Live wallpaper and printable exports, plus standalone streamer shells.
- Social features: profiles, follows and comments.
## Docker Install

Requires Docker with Compose v2.

Pull the published image:

```bash
cp .env.example .env
# set POSTGRES_PASSWORD and SESSION_SECRET (32+ characters)
docker compose -f docker-compose.ghcr.yml up -d
```

Pin a release with `TRACKRECORD_VERSION=v2.0.0` in `.env`. To build the image locally instead:

```bash
docker compose up -d --build
```

The app runs at <http://localhost:3000>. On first start, open it and create the administrator account in the browser. There are no auth environment variables to generate.

The database lives in the `db_data` volume. `POSTGRES_PASSWORD` is required; Compose derives `DATABASE_URL` internally, so it does not need to appear in `.env`. Postgres is published on `127.0.0.1` only.

Migrations run automatically before the server starts. If a migration fails, the container exits with a clear log instead of serving a half-migrated database.

Daily backups are written to the `backups_data` volume and can be created or downloaded from **Admin → Backups**. Restore is a documented CLI operation in [docs/backups.md](docs/backups.md).

Resized cover art is served from the local proxy into the disposable `covers_data` volume; it is safe to delete and rebuilds as needed.

Docker Compose can also read the database password and session secret from Compose secret files instead of `.env`, and the app container's runtime UID/GID can be set with `PUID`/`PGID`; see [docs/deployment.md](docs/deployment.md#docker-compose-secrets) and [Runtime UID/GID](docs/deployment.md#runtime-uidgid).

Check it is alive at <http://localhost:3000/api/health>. Full deployment notes are in [docs/deployment.md](docs/deployment.md).

## Local Development

Requires Node 22+ and Postgres 16 (the compose `db` service is fine).

```bash
npm install
cp .env.example .env
# set SESSION_SECRET and POSTGRES_PASSWORD
# uncomment DATABASE_URL and point it at localhost:
# DATABASE_URL=postgres://trackrecord:trackrecord@localhost:5432/trackrecord
npm run db:migrate
npm run dev
```

Open <http://localhost:3000> and create the first admin account in the browser.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | production build |
| `npm run build:migrate` | bundle the standalone migration runner |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run db:generate` | generate a migration from schema changes |
| `npm run db:migrate` | apply pending migrations |
| `npm run db:studio` | Drizzle Studio |
| `npm run credentials:encrypt` | encrypt existing plaintext integration credentials after upgrading |

## Authentication

TrackRecord is multi-user. Passwords are hashed with `scrypt` from `node:crypto` and stored as `scrypt:salt:hash`; the browser holds an encrypted, HTTP-only session cookie managed by `iron-session`. `proxy.ts` (Next 16's renamed middleware) protects the app pages and API routes, and the Server Actions check the session again before writing.

The first admin is created in the browser from `/login` while the database has no users. The form creates the account transactionally, makes it an admin, and signs it in. After that, admins can create passwords directly or issue single-use invite links; invitees choose their own username and password at `/invite/<token>`. Roles are `admin` and `user`, and the last admin cannot be demoted or deleted. Everyone's albums, entries, tags, settings and collection are scoped by `user_id`, so accounts never see each other's journals.

Sign-in accepts a username or email. Five failed attempts from one client address block that address for fifteen minutes.

Forgot your password? Use **Forgot password?** on the sign-in page to receive a single-use reset link by email (valid for 60 minutes). Password reset requires SMTP to be configured; signed-in users can also change their password in Settings.

Sessions last 30 days and are ended with the **Log out** control in the hamburger menu. Cookies are `Secure` in production, which works on `localhost`. If you serve the app over plain HTTP on a LAN address, set `SESSION_COOKIE_SECURE=false` in `.env`.

Integration tokens, API keys and passwords are encrypted with AES-256-GCM using a key derived from `SESSION_SECRET`. They are never sent back to the browser: Settings shows whether a secret is saved and offers an explicit clear action. Changing `SESSION_SECRET` makes existing secrets unreadable, so re-enter them after rotating it.

## Theme

TrackRecord uses a monochrome palette built on `#242424` (ink) and `#f6f5ef` (cream), with pink for Loved and gold for Desert Island Disks. Use the Light/Dark/Auto control in the hamburger menu or in Settings; Auto follows the operating system. The choice is stored in this browser and applied before first paint.

## Documentation

- [docs/architecture.md](docs/architecture.md) — stack, routes and request flow
- [docs/data-model.md](docs/data-model.md) — tables, rating tiers and account bootstrap
- [docs/terminology.md](docs/terminology.md) — canonical user-facing language
- [docs/integrations.md](docs/integrations.md) — MusicBrainz, ListenBrainz, Lidarr, Subsonic and streaming links
- [docs/csv-import.md](docs/csv-import.md) — CSV format and import behaviour
- [docs/backups.md](docs/backups.md) — scheduled backups and restore
- [docs/jobs.md](docs/jobs.md) — background job queue and worker
- [docs/notifications.md](docs/notifications.md) — email digests, SMTP setup and unsubscribe
- [docs/deployment.md](docs/deployment.md) — GHCR image, Compose, migrations and upgrades
- [docs/roadmap.md](docs/roadmap.md) — done, next and later work
- [CHANGELOG.md](CHANGELOG.md) — release history

## Brand

The site header uses the tag-free TrackRecord wordmark, tinted to the active theme via a CSS mask (`public/brand/wordmark.png`). Source exports live in `assets/`. The favicon and Apple touch icon are generated from `assets/favicon.png` into `app/icon.png` and `app/apple-icon.png`. Headings use Baloo 2 and body/UI text uses Quicksand, with system fallbacks.

## Status

- **Milestone 1 (foundation):** Next.js scaffold, art-first theme, database schema, Docker Compose and health check.
- **Milestone 2 (metadata):** MusicBrainz search with a 1 req/sec queue and retries, `/api/search`, album caching via `/api/albums`, cover art with an initials fallback, and the `/search` page.
- **Milestone 3 (entries):** album pages, track/edit/delete entries, half-star ratings plus Loved and Desert Island tiers, review, listened date, up to three favourite tracks, tags, and the vinyl collection tracker.
- **Milestone 4 (library):** the home grid with filters for listened / Listen Later / Loved / Desert Island Disk / In Vinyl Collection / Vinyl Wanted, tag filtering, sorting and a Desert Island counter.
- **Milestone 5 (metadata tools):** genre chip editor with MusicBrainz and in-journal auto-fill, on-demand tracklist fetching, refresh-from-MusicBrainz, and favourite-track suggestions.
- **Milestone 6 (auth):** single-user password sign-in with scrypt hashing and encrypted session cookies, and a `proxy.ts` guard for pages and APIs.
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
- **Milestone 21 (V1.1 polish):** CSV export, Gallery/List/Table home views, artist search results with discography pop-outs, full-length album callouts on artist pages and general snagging.
- **Milestone 22 (accounts and operations):** multi-user accounts with admin and user roles, admin account creation and invite links, role changes, profile and password management, clear-data and delete-account flows, login throttling, encrypted integration secrets, an admin health page, scheduled and manual backups with documented restore, and the versioned GitHub footer link.
- **Milestone 23 (background worker):** a durable Postgres job queue and worker with retries, backoff, deduplication, stale-lock recovery and retention; Lidarr, Subsonic and discovery work no longer runs in `after()` callbacks, and Admin shows queue health plus failed-job retry.
- **Milestone 24 (email notifications):** optional daily or weekly new-release digests from artists you rate highly; SMTP configuration, signed one-click unsubscribe, delivery history and a Settings test-email action.
- **Milestone 25 (Listen Later playlist):** optional Subsonic/Navidrome playlist kept in album order, rebuilt in the background whenever the Listen Later list changes.
- **Milestone 26 (Record Wall):** edge-to-edge artwork grid with hidden controls, zoom/pan, fullscreen, Picture Frame ambient mode, album back-cover detail and the My TrackRecord filters and sorts.
- **Milestone 27 (packaging and first run):** GHCR image pipeline and registry Compose file, one-image startup migrations, browser first-admin setup, simplified database configuration and deployment docs.
- **Milestone 28 (custom albums and polish):** password reset emails, custom entries without MusicBrainz, uploaded album art and Cover Art Archive alternatives, CSV genres, genre autocomplete, integration completeness summaries, embedded genre editor and list/table favourite indicators.