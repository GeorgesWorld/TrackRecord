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
- **Milestone 22 - Authentication and Production Build Polish** — tidy up, snagging, skeletons, empty states, error handling, test suite, multi-user accounts and management, encrypted credentials and more.

## Current Milestone (22):

 - Multi-user accounts with admin role.
    - Admin role includes extra admin page within hamburger menu for error messages and health checking.
 - Account management: display name, email and password changes. Option to delete account or clear account data (red button with "type DELETE" verification). Environment-seeding strategy becomes bootstrap-only or change-detected (help me decide this).
 - Create test user (admin) and migrate seeded data here so that the seeded test database os separate from production data.
 - Login throttling
 - Encrypted integration credentials at rest, keyed from `SESSION_SECRET` and stop round-tripping secrets to the settings UI. Credentials stay out of logs and errors too.
 - Automated test suite. A few integration tests around entries, CSV and discovery to reduce regression risk.
 - Backup/restore routine: Migrations are additive, which helps, but a failed deploy currently relies on restoring the DB/volume manually. Solution: scheduled pg_dump, retention policy, and tested restore. Configured in Admin menu.
 - Review NPM advisories.
 - Background worker: currently ingestion and integrations are request/after() driven.
 - add small link to the github repo in the page footer.
 - Update docs

## Later

- **New Releases page:** give New Releases a dedicated route with the release window and artist metadata, instead of only the section on Track a Record.
- **Automated tests:** integration coverage around entries, CSV import/export and discovery, plus a browser smoke suite and CI.
- **Background worker:** move request/`after()`-driven ingestion and integrations onto a durable job queue.
- **Production deployment hardening:** reverse proxy, TLS, registry-pushed images and an external deployment runbook.
- **Record Wall:** full-screen artwork grid with hover navigation and ambient rotation. The menu item is visible but disabled until the route exists.
- **Email notifications:** new-release alerts and rating prompts. `users.email` exists, but nothing is sent and the redesign deliberately keeps alerts on the Track a Record page.
- **Desktop/mobile shells:** standalone streamer UI, live wallpaper exports and printable artwork.
- **Public Profiles and Social features:** profiles, follows, comments.
- **OpenID Integration** - For use with authelia or authentik.

## Explicitly out of scope for now

- Email sending in this version.
- Exact Spotify or Apple Music album links (they need developer apps and token storage).
- Wallpaper export and standalone streamer shells.
- **Discogs collection sync** beyond the initial import.
- **Discogs import:** collection and wish list import with pagination, token auth, fuzzy matching and a review-and-confirm step. CSV import covers the first migration path.
