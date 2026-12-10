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
- **Milestone 11 — discovery:** ListenBrainz recommendations and new-release alerts on the Track a Record page.
- **Milestone 12 — CSV import:** Settings CSV upload with MusicBrainz matching, documented format and downloadable template.
- **Milestone 13 — metadata review:** refresh from MusicBrainz now previews a field-by-field diff and only replaces the fields you confirm.
- **Milestone 14 — Lidarr requests:** album pages can request the release group in Lidarr, adding missing artists unmonitored and reporting existing albums.
- **Milestone 15 — Lidarr settings actions:** Test and save validates credentials before storing them, and Look for albums in Lidarr bulk-requests the library or a chosen filter with a per-run summary. New albums also sync automatically when their first entry is saved.
- **Milestone 16 — music server lookup:** album pages check a configured Subsonic-compatible server and link to the album when it is present.
- **Milestone 17 — background discovery:** ListenBrainz recommendations and new-release alerts are stored per user and refreshed after the response, so Track a Record never waits on the network.
- **Milestone 18 — recommendation tuning:** suggestions can be hidden for 30 days or forever and restored from Settings, the minimum scrobble count is configurable from 1 to 10, and new-release alerts only cover the last 12 months.
- **Polish** — tidy up, snagging, skeletons, empty states, error handling

## Next

- **Scheduled discovery refresh:** keep stored suggestions warm on a timer instead of only when Track a Record is opened.

## Later

- **Record Wall:** full-screen artwork grid with hover navigation and ambient rotation. The menu item is visible but disabled until the route exists.
- **Discogs import:** collection and wish list import with pagination, token auth, fuzzy matching and a review-and-confirm step. CSV import covers the first migration path.
- **Scrobble import:** ListenBrainz or Last.fm history backfill, mapping scrobbles to release groups. The current ListenBrainz use is recommendations only.
- **Email notifications:** new-release alerts and rating prompts. `users.email` exists, but nothing is sent and the redesign deliberately keeps alerts on the Track a Record page.
- **Account management:** display name, email and password changes. Deferred until the environment-seeding strategy becomes bootstrap-only or change-detected.
- **Encrypted integration credentials** at rest, keyed from `SESSION_SECRET`.
- **Multi-user accounts and public profiles.**
- **Desktop/mobile shells:** standalone streamer UI, live wallpaper exports and printable artwork.
- **Social features:** profiles, follows, comments.
- **Discogs collection sync** beyond the initial import.
- **Export to CSV** produces CSV file from user data in same format as import.
- **New Releases Page** 

## Explicitly out of scope for now

- Email sending in this version.
- Exact Spotify or Apple Music album links (they need developer apps and token storage).
- Wallpaper export and standalone streamer shells.


## Current Snagging

### Album page:
- Status Listen Later should not be allowed when rating is applied. Applying rating should imply 'listened' status. Listen Later button should go next to rating options and remove rating if selected. Likewise listen later should eb removed if rating applied.
- Favourite Tracks drop down menus should be same design as date picker.
- Save changes button should appear right at the bottom, after genres
- Refresh metadata and Request in Lidarr should come on new line after streaming services links.
- Spotify search links don't seem to work

### Home page:
- 'Rating' filter should be named 'Rated'
- Currently no way to change filters ascending or descending.
- Filter menu should be hidden by default in a drop down.
