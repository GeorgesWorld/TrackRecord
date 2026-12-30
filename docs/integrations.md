# Integrations

TrackRecord is local-first. Integrations are optional, configured in **Settings**, and must degrade gracefully when unavailable: the journal and collection features never depend on an external service. ListenBrainz and MusicBrainz are available to every account; **Lidarr and Subsonic/Navidrome are admin-only** and are hidden from regular users, including the album-page music-server link.

## Status

| Integration | State | Used for |
| --- | --- | --- |
| MusicBrainz | Built | search, album metadata, genres, tracklists, new releases |
| Cover Art Archive | Built | cover art |
| ListenBrainz | Built | recommendations from recent scrobbles |
| MusicBrainz new releases | Built | releases by artists rated at or above the threshold |
| Streaming search links | Built | YouTube, Spotify, Apple Music search links |
| CSV import | Built | importing albums and entries from a file |
| Lidarr | Built | automatic requests when an album is first tracked, plus bulk requests in Settings |
| Subsonic / Navidrome | Built | checking a local music server and linking to the album |
| SMTP email | Built | optional new-release digests |
| Discogs | Later | importing vinyl collection and wish list |

## MusicBrainz

- Base URL: `https://musicbrainz.org/ws/2`
- User agent: `TrackRecord/2.2 (https://github.com/GeorgesWorld/TrackRecord)`
- Rate limit: one request per second, enforced by a process-wide queue in `lib/musicbrainz/client.ts`. Interactive requests take priority over background enrichment, discovery and new-release work.
- Search results are cached in memory for five minutes with a 24-hour stale fallback when MusicBrainz is unavailable; concurrent identical searches share one in-flight request. Album metadata and tracklists are cached in Postgres.
- Stale searches are cancelled when the browser aborts them; queued requests are skipped and running requests are aborted once no other caller is waiting.
- `429`/`503` responses honour `Retry-After` with a shared cooldown. Interactive searches retry up to six times (transport failures retry twice with an 8-second timeout); background work uses a longer timeout and four attempts.
- Track a Record renders matching local albums immediately while MusicBrainz is queried. Album results are fetched first so their retries are not delayed behind artist lookups; artist results are then appended and merged by MusicBrainz relevance. Equal-relevance album results keep the album-before-EP/single ordering.
- If the artist lookup fails, album results remain visible with a notice. If the album lookup fails, local matches remain visible; if none exist, the page reports whether MusicBrainz is rate-limiting, unavailable, timed out or unreachable. The error state includes a **Try again** button.
- Album results already in the signed-in user's journal show **Already tracked** as a link to that album in both search results and the artist discography pop-out. Other users' albums do not count.
- Artist entries open a pop-out discography; individuals are labelled **Artist** and groups **Group**.
- Discographies group **Albums** first, then **EPs**, **Singles** and other release types, newest first inside each group (up to 500 release groups).
- Artist pages add a collapsible **Full-length albums** callout listing studio albums by that artist that are not already in the journal. Live, compilation, remix and similar secondary types are excluded from that callout.
- No credentials are required.

## ListenBrainz

Recommendations from recently scrobbled releases that are not already in TrackRecord.

- Configured in **Settings** with the ListenBrainz username; a user token is optional and required for private profiles. The token is sent with listen lookups and validated before saving.
- The **Recommendations from your scrobbles** subsection of the ListenBrainz settings holds the minimum scrobble count (three by default, adjustable from 1 to 10) and the restore action for hidden suggestions.
- Reads `GET /1/user/<username>/listens?count=100` from `lib/discovery.ts`, groups listens by release group, and only recommends groups that reach the configured minimum scrobbles.
- The top six groups are resolved through MusicBrainz for title, artist, year and cover art.
- Recommendations are cached in Postgres per user and are only shown on the Track a Record page. The page reads the last snapshot immediately; when it is missing or older than 15 minutes, a `discovery.refresh` job is queued and the page polls briefly for the result. Changing the ListenBrainz username, the minimum scrobbles, the release threshold or the release window discards the stored snapshot and rebuilds it with the new settings.
- Every suggestion has a single ✕ button. Hiding one removes it from both lists immediately; Settings shows how many are hidden and can bring them all back.
- ListenBrainz does **not** provide genres for release groups. Genre auto-fill uses MusicBrainz plus genres already used in the user's TrackRecord.

## New releases

For artists with at least one album rated at or above the configured threshold, browse MusicBrainz for recent release groups.

- Threshold options: 3 stars, 4 stars, 5 stars and above, Loved, Desert Island Disks only.
- Default threshold: Loved (6.0 and above). The comparison uses the stored rating scale, so 6.0 and 7.0 are included.
- The **Release window** defaults to 12 months and can be set from 1 to 36 months in Settings.
- Results appear on the Track a Record page. There is deliberately no email or push notification in this version.
- The release-group browse is rate-limited by the shared MusicBrainz queue. Results are cached in memory for 24 hours, capped at eight artists and eight albums per background refresh.
- Only albums first released inside the chosen window are shown, and albums already in the library or hidden from suggestions are excluded.
- Recommendations and new releases share one stored snapshot. Track a Record never waits on either source: the last snapshot is served immediately and refreshed in the background when it is over 15 minutes old. Saving a new ListenBrainz username, minimum scrobbles, release threshold or release window clears the snapshot so the next visit reflects the change.

## Scheduled discovery refresh

The app runs one scheduler per server instance, started from `instrumentation.ts`. Every five minutes it queues refresh jobs for snapshots older than the 15-minute TTL, so suggestions are ready before Track a Record is opened. The durable worker performs the network work; the same database claim used by page loads prevents duplicate refreshes across instances. Set `DISCOVERY_REFRESH_INTERVAL_MS` to override the five-minute tick (minimum 10 seconds); this is mainly useful for testing. The timer is best-effort: if the app is stopped, no refresh is queued until it starts again, and queued jobs wait for the worker.

## Streaming search links

Album pages link out to search results, not to exact releases:

- YouTube: `https://www.youtube.com/results?search_query=<artist> <title>`
- Spotify: `https://open.spotify.com/search/<artist> <title>/albums`
- Apple Music: `https://music.apple.com/search?term=<artist> <title>`

Exact-album links require Spotify/Apple developer applications and token storage, so they are out of scope for now.

## Lidarr

TrackRecord requests albums in Lidarr automatically and also offers a manual bulk request from Settings. Both paths need the server address and API key, which are validated by **Test and save** before they are stored.

- Lidarr identifies artists and albums by MusicBrainz IDs, so TrackRecord matches on the stored artist and release-group MBIDs.
- Requesting an album adds the artist unmonitored when it is not in Lidarr, then adds the release group monitored and starts a search. Nothing else by the artist is downloaded.
- If the album is already in Lidarr, the request is a no-op that reports the existing album instead of duplicating it.
- Saving an album's **first entry** also requests it automatically, including albums added through CSV import. The request is queued as a `lidarr.request-album` job, so tracking an album never waits on Lidarr; missing credentials are a no-op and failures retry in the background. See [jobs.md](jobs.md).
- Errors are returned as inline status text and never block the journal; a request failure leaves the entry untouched.
- The client lives in `lib/integrations/lidarr.ts`, uses `X-Api-Key`, and gives up after 20 seconds.
- **Completeness summary:** Settings shows how many eligible library albums are currently in Lidarr (for example `1/57 albums in Lidarr · 56 missing`) and a Refresh control. A background `integrations.check-status` job checks every album read-only; results are stored in `album_integration_status`. Custom albums without MusicBrainz IDs are excluded from the Lidarr denominator.

### Settings actions

The Lidarr block in Settings has two controls:

- **Test and save:** validates the server address and API key against Lidarr's status and quality-profile endpoints. Credentials are saved only when the test succeeds; a failed test leaves the existing saved values untouched and shows the Lidarr error inline.
- **Look for albums in Lidarr:** a manual bulk action that checks every tracked album, or every album in a chosen filter (All, Rated, Listened, Loved, Desert Island Disks, Listen Later, In Vinyl Collection, Vinyl Wanted), and requests the missing ones. It reports how many were requested, already present, skipped for a missing artist ID, or failed, and it only runs when pressed. Artists are cached for the run, so each artist is resolved once.

The ListenBrainz and Subsonic/Navidrome blocks each have the same **Test and save** pattern: credentials are validated first and only stored on success.

## Subsonic / Navidrome

Album pages check whether the album is already in a Subsonic-compatible music server when its URL, username and password are saved in Settings. The check streams inside a Suspense boundary, so the album page does not wait on the server.

- **Completeness summary:** Settings shows how many library albums were found on the music server (for example `1/57 albums found on your music server · 56 missing`) with a Refresh control. The same background status check used for Lidarr searches each album by artist and title and stores the result.

- Uses the Subsonic `search3.view` endpoint with token authentication (`md5(password + salt)`), server-side only.
- Searches by artist and title, then accepts only an album whose normalized title matches.
- Found albums are linked from the page. Navidrome album routes use `/app/#/album/<id>/show`; other Subsonic forks use `/app/#/album/<id>`.
- Not found shows **Not in your music server**. A failure shows **Music server unavailable**, with the server's reason in the tooltip.
- Results are cached in memory for ten minutes per title and artist, so a newly imported album can take up to ten minutes to appear as found.
- Album lookup is read-only. The separate sync option below is what writes ratings and stars.

### Rating Sync

Settings → Subsonic / Navidrome has a **Rating Sync** subsection with a mode and a manual action:

- **Off** (default), **Album ratings only**, or **Album ratings + favourite tracks**.
- Album ratings are pushed with `setRating` on the matched album. Subsonic only accepts whole stars, so 0.5–5 ratings are rounded to 1–5; Loved and Desert Island Disks become five stars.
- Favourite tracks are matched by normalized title against the album's songs and starred with `star`. Unmatched titles are reported. Stars are only added, never removed, and unrated albums are not cleared on the server.
- Saving an entry, including through CSV import, queues a background sync for that album when sync is enabled. The **Sync now** button saves the chosen mode and pushes the whole library, reporting albums synced, ratings, stars, unmatched tracks and failures.
- Clearing the server URL, username and password and pressing **Test and save** disables the integration and turns sync off.

### Listen Later playlist

Settings → Subsonic / Navidrome has a **Listen Later playlist** checkbox. When enabled, TrackRecord keeps a playlist named `Listen Later` on the server:

- Every album currently marked Listen Later is included, ordered by when it was added to the list. Tracks inside each album follow the server's disc and track numbers, so the album tracklist stays intact.
- Albums that are not present on the music server are skipped. A later rebuild picks them up if they appear.
- Adding, rating or deleting a Listen Later album, importing entries, enabling the option, or pressing **Sync now** rebuilds the playlist in the background. The playlist is only rewritten when its contents or order actually changed.
- Matching is case-insensitive on the playlist name. The playlist is left in place if the option is later disabled.
- Uses `getPlaylists`, `getPlaylist`, `getAlbum`, `createPlaylist` and `updatePlaylist`; removals run from the end so indices stay valid.

## CSV import

Settings → Import accepts a UTF-8 CSV file and upserts entries by MusicBrainz release-group ID, or by artist and title when no ID is supplied. It is the supported first migration path from a spreadsheet or another journal. The full column list and examples live in [csv-import.md](csv-import.md). The empty template is served from `/templates/trackrecord-import.csv`.

## Discogs

Deferred. Importing a collection requires pagination, personal-token auth, and fuzzy matching Discogs releases to MusicBrainz release groups. When built, it will have a review-and-confirm step rather than a silent one-click import.

## Credential storage

Integration credentials are stored in `app_settings` and only read by server code. The token, API-key and password columns are encrypted with AES-256-GCM using a key derived from `SESSION_SECRET`; URLs, usernames and non-secret options stay plaintext so the UI can render them without decrypting anything.

Secrets never round-trip to the browser. Settings shows whether each secret is saved and offers an explicit **Clear saved token/key/password** action; leaving the field blank keeps the stored value. New values are encrypted before writing, and `npm run credentials:encrypt` upgrades rows that predate encryption.

Existing rows are decrypted transparently on read, so an upgrade is safe even before the migration script runs. Changing `SESSION_SECRET` makes stored secrets unreadable: re-enter them after rotating it, and keep the secret with your database backups.
