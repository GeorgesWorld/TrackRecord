# Changelog

All notable changes to TrackRecord are documented here. Releases are beta unless stated otherwise.

## [2.5.0] — 2027-01-02

### Added

- Runtime `PUID`/`PGID` support for the app container (defaults `100`/`101`). The entrypoint updates `backups_data`/`covers_data` ownership, then drops privileges before migrations and the server run.
- Docker Compose secrets support via `docker-compose.secrets.yml`, with app support for `DATABASE_URL_FILE`, `DATABASE_PASSWORD_FILE`, `SESSION_SECRET_FILE` and `SMTP_PASSWORD_FILE` while keeping `.env` mode compatible.

### Changed

- Album entries auto-save as fields change, with the **Track record** and **Discard entry** actions moved to the top of new entries; existing entries use inline save status and keep explicit **Remove entry**.
- Settings preferences (home view, full width, release threshold/window, minimum scrobbles, Subsonic sync mode and Listen Later playlist) now save immediately on change. Credential, profile, password, email and admin actions keep their explicit buttons.
- With **Use full width** enabled, the Desert Island Disks callout now spans the full width and its cards match the regular grid card size.

## [2.4.0] — 2026-12-31

### Added

- Local cover proxy/cache in `/api/covers`, resizing Cover Art Archive and uploaded artwork to WebP/AVIF buckets with content-hashed immutable URLs and a disposable `covers_data` cache volume.
- Loading placeholders and delayed loading rings for cover images, with near-viewport image mounting.

### Changed

- Cover art uses responsive `next/image` sizes through the local proxy.
- Record Wall renders only the visible tile range plus a small overscan, so large libraries no longer mount every cover at once.

## [2.3.0] — 2026-12-30

### Added

- **Use full width** option in Settings → Home for My TrackRecord; Desert Island Disks stay centred. Migration `0016` adds `app_settings.home_full_width`.
- Fun custom 404 page.
- Search results and artist discographies now show **Already tracked** links for albums in the signed-in user's journal.

### Changed

- Moved **Custom entry** from My TrackRecord to the top right of Track a Record.
- Removing an entry now returns to My TrackRecord.
- Updated tracklist copy to explain automatic background fetching and manual refresh.
- MusicBrainz search now prioritises interactive requests over background work, shares duplicate in-flight requests, cancels stale searches, honours `Retry-After`, retries busy responses up to six times, and reports rate limits, unavailability, timeouts and network failures separately. Search renders local library matches immediately, loads album results before artist lookups, keeps partial results visible with a notice, falls back to stale cached results and local matches, and offers **Try again** on errors.

### Fixed

- Database backups now use the PostgreSQL 18 client (compatible with PostgreSQL 16 and newer servers), write through a temporary file so failed dumps are not listed, and log the underlying `pg_dump` error.

## [2.2.0] — 2026-12-17

### Added

- Table view **Date Rated**, **Date Added** and **Last Updated** columns, plus a **Columns** control to hide or show optional columns (remembered per browser).
- CSV import `date_added` accepts `YYYY-MM-DD` or an ISO timestamp; export includes `rated_on` and `date_added`.

### Changed

- Merged `listened_on` and `rated_at` into a single required `rated_on` date. Rating an album now requires the date; re-rating preserves it, and Listen Later clears it.
- Sorting by **Date Rated** now completely excludes Listen Later entries on My TrackRecord and the Record Wall.
- Table view places **Vinyl Collection** directly after **Genre**.
- CSV `rated_on` replaces `listened_on`; legacy `listened_on`/`date_listened` headers remain accepted on import.
- Migration `0015` safely backfills `rated_on` from `listened_on`, otherwise the UTC date of `rated_at`, otherwise `created_at`, before dropping the old columns.

## [2.1.0] — 2026-12-16

### Added

- **Forgot password** on the sign-in page: emails a single-use reset link that expires after 60 minutes. Tokens are stored hashed in `password_reset_tokens`, and reset links are served on a dedicated public page.
- **CSV genres:** import and export a pipe-separated `genres` column; non-empty values update the album's genres.
- **Genre autocomplete:** the album genre field suggests matching genres already used in the database as you type.
- **Integration completeness summaries:** Settings → Lidarr and Subsonic now show counts such as `1/57 albums in Lidarr · 56 missing`, refreshed by a background read-only check with a Refresh button.
- **Custom entries:** create an album without MusicBrainz at `/album/new`; custom albums can be given uploaded artwork and are added to Listen Later.
- **Album artwork controls:** upload a PNG/JPEG/WebP cover (up to 5 MB) for any album, or pick from Cover Art Archive alternatives and restore the MusicBrainz cover. Uploaded artwork is stored in Postgres and served locally.
- Favourite and Desert Island indicators in the table view; the row list already uses the shared rating badge.
- `album_art` and `album_integration_status` tables; `albums.mbid` is now nullable for custom entries.

### Changed

- Moved the genre editor into the main album entry callout, between tags and vinyl collection.
- Custom albums hide MusicBrainz-only controls (metadata refresh, tracklist fetch, autocomplete, MusicBrainz link) while keeping genres, ratings, Subsonic lookup and artwork.
- Removed the container password-reset script (`scripts/set-password.mjs`, `npm run admin:password`); password recovery now uses the emailed reset flow and requires SMTP.
- `npm run build:tools` is now `npm run build:migrate` after removing the reset CLI.

### Notes

- Take a backup before upgrading; migration `0014` adds the new tables and makes `albums.mbid` nullable.
- Password reset is unavailable until `SMTP_HOST` and `SMTP_FROM` are configured.

## [2.0.0] — 2026-12-14

The packaging and first-run release.

### Breaking

- **The first administrator is created in the browser.** `APP_USERNAME`, `APP_EMAIL`, and `APP_PASSWORD_HASH` were removed; `/login` shows a setup form while the users table is empty.
- **Database configuration is simplified.** Docker Compose builds `DATABASE_URL` from the required `POSTGRES_PASSWORD`; the database user and name are fixed to `trackrecord` in the supplied files. `POSTGRES_PASSWORD` no longer defaults to an insecure value.
- **Migrations run automatically at container startup.** The separate `migrate` service and `drizzle-kit migrate` production path were removed.
- Existing databases are unaffected: migrations apply and the setup form is skipped because users already exist.

### Added

- Browser first-admin setup with a transactional advisory lock, validation, automatic sign-in and a clear error if setup races.
- `npm run admin:password` recovery CLI for resetting a user's password from the container.
- Bundled runtime migration runner with a Postgres advisory lock, connection retries and `AUTO_MIGRATE=false` opt-out.
- GHCR publishing workflow for `ghcr.io/georgesworld/trackrecord`: multi-arch images, semver/edge/sha tags, SBOM and provenance.
- `docker-compose.ghcr.yml` registry deployment file and [docs/deployment.md](docs/deployment.md).
- Dependabot for npm, Docker and GitHub Actions; CI typecheck, lint, build, migration bundle and production audit.
- OCI labels, image healthcheck, `init` process handling and a pinned PostgreSQL 17 client for backups.

### Changed

- `npm run db:migrate` now uses the bundled runtime migrator; `drizzle-kit` remains only for generating migrations in development.
- Docker builds produce one runnable image containing migrations and the password-reset CLI.
- The Dockerfile no longer installs an unversioned PostgreSQL client.
- README, architecture, data model, deployment and backup documentation reflect the new install flow.

### Removed

- `scripts/auth-hash.mjs` and the `auth:hash` script.
- Environment-based admin bootstrap and its error paths.
- `migrate` service and drizzle-kit from the production image.

### Notes

- `npm audit --omit=dev` reports no production vulnerabilities. Four moderate advisories remain dev-only through `drizzle-kit`'s legacy `@esbuild-kit`/esbuild chain; production images do not include it, and CI gates on production dependencies.
- On an external database, create the `trackrecord` user/database or provide a full `DATABASE_URL`.
- Take a backup before upgrading; automatic migrations may change the schema.

## [1.7.0] — 2026-12-12

### Added

- **Record Wall sleeve details:** favourite tracks now show a heart in the tracklist, the rating uses the same badge as My TrackRecord at a larger size, and the sleeve shows release label, catalog number and artwork credits when MusicBrainz has them.
- Streaming links for YouTube, Spotify, Apple Music and MusicBrainz, plus a normal-looking barcode and label/catalog footer.
- **Front artwork view:** the open sleeve can flip to a full-size close-up of the cover and back again with the same animation.
- **Automatic album enrichment:** the tracklist, label, catalog number and artwork credits are fetched once in the background when an album is first tracked, imported from CSV, or a Record Wall sleeve is opened without them. The existing tracklist button remains a retry path.
- **Picture Frame improvements:** unique covers only, fixed grid options limited to the albums in the current view, a capped Best fit, and a new **Borderless** mode that mirrors the Record Wall with the bottom row clipped by the viewport.
- **Pinnable bottom controls:** the Record Wall chrome is now a single bottom bar revealed from the bottom hover zone (or the touch handle) and can be pinned visible.
- Record Wall poster and print exports are noted on the roadmap for later.

### Changed

- Removed the Record Wall's top bar and upper gradient; the back link, title/count, filters, zoom, Picture Frame, fullscreen, help and pin now live in the bottom bar.
- Wall preferences now also remember whether the bottom controls are pinned.
- Tracklist hearts match the chosen favourite titles instead of stale stored positions.

## [1.6.0] — 2026-12-12

### Added

- **Record Wall:** a full-screen, edge-to-edge artwork grid with a quiet overlay UI that appears on pointer movement or a keyboard shortcut, plus a first-run tutorial and a faint bottom-edge handle on touch devices.
- Fullscreen, tile-size zoom, mouse/touch panning and keyboard navigation. Arrow keys or WASD pan, `+`/`-` zoom, `0` resets, `F` toggles fullscreen, `P` toggles Picture Frame and `?` reopens the tips.
- The wall uses the same view presets, sort options and direction controls as My TrackRecord, without search. Filters are applied in the browser and reflected in `/wall?...` URLs.
- Clicking a cover lifts and flips it into a paper back-cover sleeve, with the tracklist on the left and the rating, listened and rated dates, vinyl status, notes, favourite tracks, genres and tags on the right. Closing reverses the animation.
- **Picture Frame:** a fixed ambient grid from 1×1 to 5×5 or **Best fit** for the viewport. One random cover turns over every 10, 20, 30 or 60 seconds (default 20); 1×1 shows a single cover with a blurred backdrop. Picture Frame pauses while the sleeve is open or the tab is hidden.
- Tracklists remain on-demand: the sleeve offers **Fetch tracklist** and updates in place when MusicBrainz returns.
- Wall preferences (tile size, Picture Frame grid and interval, tutorial seen) are device-local in `localStorage`.

### Changed

- The **Record Wall** menu item is now enabled.
- Wall covers request the 500px Cover Art Archive variant, and the sleeve and 1×1 Picture Frame request 1200px, with automatic fallback to smaller variants.
- The library query now exposes `updatedAt` and can skip tag loading for the wall payload.

## [1.5.0] — 2026-12-12

### Added

- **Listen Later playlist for Subsonic/Navidrome.** An admin option keeps a playlist named `Listen Later` in sync with every album marked Listen Later.
- Albums are ordered by when they were added; tracks inside each album follow the server's disc and track numbers so tracklists stay intact.
- Adding, rating or deleting a Listen Later album, importing entries, enabling the option, or pressing **Sync now** queues a deduplicated `subsonic.sync-playlist` job.
- Albums missing from the music server are skipped until a later rebuild finds them; the playlist is only rewritten when contents or order change.
- Disabling the option stops updates and leaves the existing playlist in place.

## [1.4.2] — 2026-12-12

### Changed

- Email digests and test emails now show the TrackRecord logo-with-tag on a dark header band instead of the `TRACKRECORD` text. The image is served from `APP_URL`, so that setting must be publicly reachable for the logo to load in mail clients.

## [1.4.1] — 2026-12-11

### Changed

- **Email digests now contain new releases only.** Rating prompts were removed because a listened entry always has a rating, so the listened-but-unrated state does not exist in the UI.
- Email preferences are just **Off**, **Daily** or **Weekly**; the redundant section toggles were removed.
- The entry model now enforces the status/rating invariant: Listen Later entries have no rating, listened entries always have one. The entry form and CSV import derive or validate status from the rating, and `entries_status_rating_check` enforces it in Postgres. The migration normalises any contradictory rows first.

### Removed

- `email_new_releases` and `email_rating_prompts` columns from `app_settings`.
- Dead rating-prompt logic, markup and documentation.

## [1.4.0] — 2026-12-11

### Added

- **Email notifications** with optional daily or weekly digests.
- **New-release alerts:** recent releases from artists rated at or above the account's release threshold, excluding tracked and hidden albums.
- **Rating prompts:** listened albums that still have no rating, sent at most once per album.
- Per-account preferences for frequency and which sections to include, plus a **Send test email** action in Settings.
- SMTP configuration through environment variables, with `APP_URL` for links.
- Signed one-click unsubscribe links and `List-Unsubscribe` headers; the endpoint works without signing in.
- `email_log` delivery history so digests and individual alerts are never sent twice.
- Admin health card showing whether email is configured and how many messages went out in the last seven days.

### Changed

- The durable job queue now handles `notifications.digest` jobs; the email scheduler only queues work and never blocks a request.
- Roadmap no longer lists email sending as out of scope.

### Notes

- Email stays off until `SMTP_HOST` and `SMTP_FROM` are set. Preferences can be saved before that and take effect once configured.
- Email addresses are not verified; use the test-email action to confirm delivery.
- Digest times are UTC. `EMAIL_DIGEST_HOUR_UTC` defaults to 8 and `EMAIL_WEEKLY_DAY` to Monday.

## [1.3.1] — 2026-12-11

### Added

- **A–Z** sort on My TrackRecord, first in the sort menu. It orders albums by title, then artist.
- Choosing a sort now applies that sort's natural direction: A–Z and Artist ascending, date and rating sorts descending. Use the Direction control to flip it.

### Removed

- Tag filtering controls from the home filter menu. Tags remain editable on entries and visible on albums.

## [1.3.0] — 2026-12-11

### Added

- **Durable background job queue** backed by Postgres. Jobs survive restarts and are safe to share between app replicas.
- Worker with configurable concurrency and polling (`WORKER_CONCURRENCY`, `WORKER_POLL_MS`), exponential retry backoff, deduplication, stale-lock recovery and job retention.
- Job types for Lidarr requests, Subsonic album syncs and discovery refreshes.
- **Admin → Health** shows queued, running and failed job counts, lists recent failures and can retry all failed jobs.
- Documentation in [docs/jobs.md](docs/jobs.md).

### Changed

- Automatic Lidarr requests, Subsonic syncs and discovery refreshes now enqueue durable jobs instead of running in `after()` callbacks.
- The scheduled discovery tick now queues refreshes; the worker performs the network work.
- Queued integration jobs for a removed account become no-ops and are pruned normally.

## [1.2.1] — 2026-12-11

### Changed

- **Lidarr and Subsonic/Navidrome are now admin-only.** Their Settings blocks, the bulk request controls and Sync now are hidden for regular users, and album pages only show the music-server link for admins.
- The corresponding Server Actions and the automatic entry/import sync hooks reject non-admin users, so previously saved credentials cannot be used after an account is demoted.
- ListenBrainz remains available to every account.

## [1.2.0] — 2026-12-11

The accounts and operations release.

### Added

- **Multi-user accounts** with admin and user roles. The first admin is bootstrapped from the environment only while the database has no users.
- Admin account creation, single-use invite links that expire after seven days, role promotion/demotion and account deletion.
- Account management for every user: display name, email, password change, clear journal data and delete account with a typed `DELETE` confirmation.
- **Login throttling:** five failures from one client address block sign-in for fifteen minutes.
- **Admin page** with database health, account administration, pending invitations, and scheduled and manual backups.
- Daily and weekly `pg_dump` backups with retention, download from Admin, and a documented CLI restore in [docs/backups.md](docs/backups.md).
- **Encrypted integration secrets** with AES-256-GCM, keyed from `SESSION_SECRET`. Secrets no longer round-trip to Settings; saved values show a placeholder and an explicit clear action.
- GitHub release link in the footer showing the current version.
- `npm run credentials:encrypt` to encrypt credentials stored before the upgrade.

### Changed

- Sign-in now accepts a username or email as well as a password.
- Environment credentials are bootstrap-only; changing `.env` after first run no longer overwrites accounts.
- Cleaned up double-encoded UTF-8 introduced while editing documentation, UI copy and code during development.
- README, architecture, data model, integrations and roadmap docs describe the multi-user model, credential encryption and backups.

### Notes

- `npm audit --omit=dev` reports no production vulnerabilities. The remaining moderate advisories are in `drizzle-kit`'s dev-only `@esbuild-kit` chain; the suggested fix is a breaking downgrade, so it is deferred until an upstream release.
- Changing `SESSION_SECRET` makes existing encrypted integration credentials unreadable; re-enter them after rotating it and store the secret with your database backups.
- Automated tests, the background worker, open registration and production TLS/deployment hardening remain on the roadmap.

## [1.1.1] — 2026-12-11 — beta

### Added

- **Multi-user accounts** with admin and user roles. The first admin is bootstrapped from the environment only when the database has no users.
- Admin account creation, single-use invite links, role promotion/demotion and account deletion.
- Account management for every user: display name, email, password change, clear journal data and delete account with a typed DELETE confirmation.
- **Login throttling** after repeated failures.
- **Admin page** with database health, account management, invitations and scheduled database backups.
- Daily and weekly `pg_dump` backups with retention, manual backups, download from Admin and documented CLI restore.
- GitHub release link in the footer showing the current version.
- Encrypted integration secrets at rest, keyed from `SESSION_SECRET`; secrets are no longer sent back to the Settings UI.

### Changed

- Sign-in now takes a username or email as well as a password.
- Settings shows saved-secret placeholders and explicit clear actions instead of round-tripping credentials.
- Environment credentials are bootstrap-only; changing `.env` after first run no longer overwrites account changes.

### Notes

- Changing `SESSION_SECRET` makes existing encrypted integration credentials unreadable; re-enter them after rotating it.
- Test suites, the background worker and production TLS/deployment are deferred to Later.

## [1.1.0] — 2026-12-11 — beta

### Added

- **Subsonic / Navidrome Rating Sync**, with modes for Off, Album ratings only, or Album ratings + favourite tracks. It runs automatically after entry saves and CSV imports, and can be pushed manually with **Sync now**.
- **CSV export** in Settings → Import, downloading the full journal in the same column format as the importer.
- **Gallery, List and Table views** for My TrackRecord. The chosen view persists through filters, search, sorting and direction.
- **Rating-grouped List view** with star, Loved and Desert Island headers, plus larger ratings and album titles.
- **Artist results in search**, including a discography pop-out grouped into Albums, EPs, Singles and other releases.
- **Full-length album callouts** on artist pages for albums not already in the journal.

### Changed

- Search mixes artists and albums into one **relevance-ordered** list. Equal-relevance album results still keep album-before-EP/single ordering.
- Individual artists are labelled **Artist** rather than Person.
- Subsonic album ratings are rounded to Subsonic's whole-star scale; Loved and Desert Island become five stars. Favourite stars are only added, never removed.
- Clearing all Subsonic credential fields disables the integration and turns Rating Sync off.

### Notes

- Discographies load up to 500 release groups and may take a few seconds for prolific artists because MusicBrainz allows one request per second.
- The full missing-album callout excludes live, compilation, remix and similar secondary release types.

## [1.0.0] — 2026-12-10 — beta

- First beta release: journal and ratings, vinyl collection, MusicBrainz metadata, ListenBrainz discovery and New Releases, Lidarr requests, Subsonic lookup, CSV import, authentication and Docker deployment.

# Pre-release Milestones

## Completed Milestones

- **Milestone 1 — foundation:** Next.js scaffold, Postgres schema, Docker Compose, health check.
- **Milestone 2 — metadata:** MusicBrainz search with a one-request-per-second queue, album caching, cover art, `/search`.
- **Milestone 3 — entries:** album pages, track/edit/delete, half-star ratings plus Loved and Desert Island Disk tiers, review, listened date, favourite tracks, tags, vinyl collection tracking.
- **Milestone 4 — library:** home cover grid with filters, tag filtering, sorting, Desert Island counter.
- **Milestone 5 — metadata tools:** genre editor with MusicBrainz auto-fill, on-demand tracklists, metadata refresh, favourite-track suggestions.
- **Milestone 6 — auth:** single-user password sign-in, encrypted sessions, proxy guard, logout, password hash helper.
- **Milestone 7 — identity:** monochrome theme, header toggle, brand assets, tag logos on the sign-in page.
- **Milestone 8 — navigation and language:** hamburger menu, My TrackRecord home, rating/recent/Listen Later presets, gold Desert Island callout, terminology cleanup, pink and gold rating accents.
- **Milestone 9 — journal workflow:** in-library search, artist pages, rating timestamps, custom date picker, streaming search links, album section order, New Entry copy.
- **Milestone 10 — settings:** account-level settings table, default home view, release threshold, ListenBrainz/Lidarr/Subsonic credential forms with test and save buttons, Light/Dark/Auto appearance.
- **Milestone 11 — discovery:** ListenBrainz recommendations and New Releases on the Track a Record page.
