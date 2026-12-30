# Roadmap

## Planned Features

- **Album art loading and caching:** add a local image proxy/cache for Cover Art Archive artwork, resize and recompress covers to WebP/AVIF per card/grid size, serve them with content-hashed immutable URLs, use responsive `next/image` sizes with lazy loading, and add windowed/virtualized rendering for large libraries and the Record Wall so only visible covers are mounted.
- **New Releases page:** give New Releases a dedicated route with the release window and artist metadata, instead of only the section on Track a Record.
- **Automated tests:** integration coverage around entries, CSV import/export, accounts, jobs and discovery, plus a browser smoke suite and CI.
- **Production deployment hardening:** reverse proxy, TLS, and an external deployment runbook. The GHCR image pipeline and Compose deployment are now built.
- **Open registration:** self-service sign-up with email verification. Until then, admins create accounts or issue invite links.
- **Dependency advisory cleanup:** production dependencies audit clean; the remaining moderate advisories are in `drizzle-kit`'s dev-only `@esbuild-kit` chain and need an upstream release rather than a forced downgrade.
- **Record Wall posters and prints:** create print-ready artwork from individual sleeves or the whole wall.
- **Desktop/mobile shells:** standalone streamer UI, live wallpaper exports and printable artwork.
- **Public Profiles and Social features:** profiles, follows, comments.
- **OpenID Integration:** for use with Authelia or Authentik.
- **Scrobble sync:** sync and store scrobble data from a user's MusicBrainz account to sort by most listened or recently scrobbled, and filter by year in My TrackRecord and the Record Wall.
- **Crate Digger view:** a scrollable crate sorted by A–Z, genre or artist.
- **Upcoming gigs:** a page for finding upcoming gigs by tracked artists, possibly using the Ticketmaster API.
- **Library and artwork polish:** alternative artwork hover controls and enlargement, a compact filter/sort menu with rating filters and remembered selections, and an optional full-width My TrackRecord layout.
- **CSV import improvements:** rename the `want` status to `later` and handle rows where no MusicBrainz MBID match is found.
- **Auto-save forms:** update albums, Settings and Admin as changes are made without a Save button.

## Explicitly out of scope for now

- Exact Spotify or Apple Music album links (they need developer apps and token storage).
- Wallpaper export and standalone streamer shells.
- **Discogs collection sync** beyond the initial import.
- **Discogs import:** collection and wish list import with pagination, token auth, fuzzy matching and a review-and-confirm step. CSV import covers the first migration path.
