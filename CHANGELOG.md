# Changelog

All notable changes to TrackRecord are documented here. Releases are beta unless stated otherwise.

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
