# Roadmap

This roadmap merges the original MVP plan with the journal redesign. Completed work is kept short; the detail lives in the other docs.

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
- **Milestone 12 — CSV import:** Settings CSV upload with MusicBrainz matching, documented format and downloadable template.
- **Milestone 13 — metadata review:** refresh from MusicBrainz now previews a field-by-field diff and only replaces the fields you confirm.
- **Milestone 14 — Lidarr requests:** saving an album's first entry requests it in Lidarr, adding missing artists unmonitored and reporting existing albums; the later settings action adds bulk requests.
- **Milestone 15 — Lidarr settings actions:** Test and save validates credentials before storing them, and Look for albums in Lidarr bulk-requests the library or a chosen filter with a per-run summary. New albums also sync automatically when their first entry is saved.
- **Milestone 16 — music server lookup:** album pages check a configured Subsonic-compatible server and link to the album when it is present.
- **Milestone 17 — background discovery:** ListenBrainz recommendations and New Releases are stored per user and refreshed after the response, so Track a Record never waits on the network.
- **Milestone 18 — recommendation tuning:** one-click hiding for suggestions with restore in Settings, a configurable minimum scrobble count, and a configurable New Releases window (default 12 months).
- **Milestone 19 — scheduled discovery refresh:** an in-process scheduler keeps stored suggestions warm between visits instead of refreshing only when Track a Record is opened.
- **Milestone 20 — Subsonic sync:** optional album-rating sync and favourite-track starring to a Subsonic/Navidrome server, with automatic sync on entry changes and a manual Sync now action.
- **Milestone 21 — V1.1 polish:** CSV export, Gallery/List/Table home views, artist search results with discography pop-outs, full-length album callouts on artist pages, and general snagging.
- **Milestone 22 — accounts and operations:** multi-user accounts with admin and user roles, admin account creation, invite links, role changes, profile and password management, clear-data and delete-account flows, login throttling, encrypted integration secrets, an admin health page, scheduled and manual backups with documented restore, the versioned GitHub footer link, and a docs refresh.
- **Milestone 23 — background worker:** a durable Postgres job queue with an in-process worker, retries and backoff, deduplication, stale-lock recovery and retention; Lidarr requests, Subsonic album syncs and discovery refreshes now run as queued jobs instead of `after()` callbacks, with queue health and failed-job retry in Admin.
- **Milestone 24 — email notifications:** optional daily or weekly new-release digests from artists rated highly; SMTP delivery, signed one-click unsubscribe, delivery history, a Settings test-email action and an Admin email health card.
- **Milestone 25 — Listen Later playlist:** optional Subsonic/Navidrome playlist kept in album order, rebuilt in the background whenever the Listen Later list changes.
- **Milestone 26 — Record Wall:** edge-to-edge artwork grid with hidden overlay controls, zoom and pan, fullscreen, a Picture Frame ambient mode, an album back-cover sleeve and the same filters and sorts as My TrackRecord.
- **Milestone 27 — packaging and first run:** a GHCR image workflow, registry Compose file, automatic startup migrations with a single image, browser-based first-admin setup, simplified database environment and deployment documentation.
- **Milestone 28 — custom albums, artwork and polish:** browser password-reset emails, custom entries without MusicBrainz, uploaded album art and Cover Art Archive alternatives, CSV genres and genre autocomplete, Lidarr/Subsonic completeness summaries, the embedded genre editor and list/table favourite indicators.

## Later

- **Album art loading and caching:** add a local image proxy/cache for Cover Art Archive artwork, resize and recompress covers to WebP/AVIF per card/grid size, serve them with content-hashed immutable URLs, use responsive `next/image` sizes with lazy loading, and add windowed/virtualized rendering for large libraries and the Record Wall so only visible covers are mounted.
- **New Releases page:** give New Releases a dedicated route with the release window and artist metadata, instead of only the section on Track a Record.
- **Automated tests:** integration coverage around entries, CSV import/export, accounts, jobs and discovery, plus a browser smoke suite and CI.
- **Production deployment hardening:** reverse proxy, TLS, and an external deployment runbook. The GHCR image pipeline and Compose deployment are now built.
- **Open registration:** self-service sign-up with email verification. Until then, admins create accounts or issue invite links.
- **Dependency advisory cleanup:** production dependencies audit clean; the remaining moderate advisories are in `drizzle-kit`'s dev-only `@esbuild-kit` chain and need an upstream release rather than a forced downgrade.
- **Record Wall posters and prints:** create print-ready artwork from individual sleeves or the whole wall.
- **Desktop/mobile shells:** standalone streamer UI, live wallpaper exports and printable artwork.
- **Public Profiles and Social features:** profiles, follows, comments.
- **OpenID Integration** - For use with authelia or authentik.

## Explicitly out of scope for now

- Exact Spotify or Apple Music album links (they need developer apps and token storage).
- Wallpaper export and standalone streamer shells.
- **Discogs collection sync** beyond the initial import.
- **Discogs import:** collection and wish list import with pagination, token auth, fuzzy matching and a review-and-confirm step. CSV import covers the first migration path.
