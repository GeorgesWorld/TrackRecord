# Roadmap

This roadmap merges the original MVP plan with the journal redesign. Completed work is kept short; the detail lives in the other docs.

## Done

- **Milestone 1 — foundation:** Next.js scaffold, Postgres schema, Docker Compose, health check.
- **Milestone 2 — metadata:** MusicBrainz search with a one-request-per-second queue, album caching, cover art, `/search`.
- **Milestone 3 — entries:** album pages, track/edit/delete, half-star ratings plus Loved and Desert Island Disk tiers, review, listened date, favourite tracks, tags, vinyl collection tracking.
- **Milestone 4 — library:** home cover grid with filters, tag filtering, sorting, Desert Island counter.
- **Milestone 5 — metadata tools:** genre editor with MusicBrainz auto-fill, on-demand tracklists, metadata refresh, favourite-track suggestions.
- **Milestone 6 — auth:** single-user password sign-in, encrypted sessions, proxy guard, logout, password hash helper.
- **Milestone 7 — identity:** monochrome theme, header toggle, brand assets, tag logos on the sign-in page.
- **Milestone 8 — navigation and language:** hamburger menu, My TrackRecord home, rating/recent/Listen Later presets, gold Desert Island callout, terminology cleanup, pink and gold rating accents.
- **Milestone 9 — journal workflow:** in-library search, artist pages, rating timestamps, custom date picker, streaming search links, album section order, New Entry copy.
- **Milestone 10 — settings:** account-level settings table, default home view, release threshold, ListenBrainz/Lidarr/Subsonic credential forms, Light/Dark/Auto appearance.
- **Milestone 11 — discovery:** ListenBrainz recommendations and new-release alerts on the Track a Record page.
- **Milestone 12 — CSV import:** Settings CSV upload with MusicBrainz matching, documented format and downloadable template.

## Next

- **Metadata refresh confirmation:** show a diff-style confirm before refresh replaces manual title, artist, year or type values. Today refresh overwrites them.
- **Lidarr:** request on track plus bulk requests by filter. Credentials are stored already; the client and status UI are not built.
- **Subsonic / Navidrome:** library lookup and links. Credentials are stored already; `search3` integration is not built.
- **Background refresh for discovery:** move ListenBrainz and MusicBrainz alert refresh out of the page request so Track a Record stays fast with many artists.
- **Recommendation tuning:** let the user dismiss a recommendation or hide it for a period, and tune the minimum-listen count.

## Later

- **Record Wall:** full-screen artwork grid with hover navigation and ambient rotation. The menu item is visible but disabled until the route exists.
- **Discogs import:** collection and wish list import with pagination, token auth, fuzzy matching and a review-and-confirm step. CSV import covers the first migration path.
- **Scrobble import:** ListenBrainz or Last.fm history backfill, mapping scrobbles to release groups. The current ListenBrainz use is recommendations only.
- **Email notifications:** new-release alerts and rating prompts. `users.email` exists, but nothing is sent and the redesign deliberately keeps alerts on the Track a Record page.
- **Stats:** rating distribution, listening over time, Desert Island picks, artist and genre breakdowns.
- **Genre map / mood shuffle:** browse the library by genre and mood rather than only by rating.
- **Account management:** display name, email and password changes. Deferred until the environment-seeding strategy becomes bootstrap-only or change-detected.
- **Encrypted integration credentials** at rest, keyed from `SESSION_SECRET`.
- **Multi-user accounts and public profiles.**
- **Desktop/mobile shells:** standalone streamer UI, live wallpaper exports and printable artwork.
- **Social features:** profiles, follows, comments.
- **Discogs collection sync** beyond the initial import.

## Explicitly out of scope for now

- Email sending in this version.
- Exact Spotify or Apple Music album links (they need developer apps and token storage).
- Wallpaper export and standalone streamer shells.
