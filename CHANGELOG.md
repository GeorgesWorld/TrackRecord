# Changelog

All notable changes to TrackRecord are documented here. Releases are beta unless stated otherwise.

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
