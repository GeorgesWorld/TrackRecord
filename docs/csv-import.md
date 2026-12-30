# CSV import

Settings → Import accepts a UTF-8 CSV file and upserts one entry per row. Existing entries for the same album are updated rather than duplicated.

- Maximum 500 rows and 512 KB per file.
- The header row is required. Column order does not matter, names are case-insensitive, and spaces become underscores.
- Unknown columns are ignored.
- If the same album appears twice, the last row wins.
- Rows that fail validation are skipped and reported; valid rows are still imported.

Download the empty template from `/templates/trackrecord-import.csv`.

## Export

Settings → Import → **Export CSV** downloads every entry as `trackrecord-export.csv` using the same columns as the import. It is a straight database export: MBIDs, genres, entry values, tags joined with `|`, and favourite tracks joined with `|`. Re-importing the file is the round-trip restore path.

## Columns

| Column | Required | Values |
| --- | --- | --- |
| `mbid` | preferred | MusicBrainz **release-group** ID (UUID) |
| `title` | without `mbid` | album title |
| `artist` | without `mbid` | artist credit |
| `year` | no | four-digit year |
| `genres` | no | pipe-separated, up to 8, max 40 characters each; replaces the album's genres when non-empty |
| `rating` | no | empty, `0.5`–`5.0`, `6` (Loved), `7` (Desert Island Disk) |
| `status` | no | `listened` or `want`; blank defaults to `listened` when rated, otherwise `want`. `listened` requires a rating. |
| `rated_on` | for rated rows | `YYYY-MM-DD`; if omitted, derived from `date_added` or today. Not allowed on Listen Later rows. |
| `date_added` | no | `YYYY-MM-DD` or an ISO 8601 timestamp; sets `created_at`. Date-only values are treated as UTC midnight. Blank keeps an existing entry's date or defaults a new entry to now. |
| `collection` | no | `owned` (In Vinyl Collection), `wanted` (Vinyl Wanted), empty |
| `review` | no | up to 4000 characters; quote it if it contains commas or newlines |
| `tags` | no | pipe-separated, up to 10, max 40 characters each |
| `favourite_tracks` | no | pipe-separated, up to 3 |

`favorite_tracks` is accepted as a spelling alias. `listened_on`, `listened` and `date_listened` are accepted as legacy aliases for `rated_on`. `status` also accepts `listen later`; `collection` also accepts the display labels. Export includes `rated_on` and `date_added` as `YYYY-MM-DD` dates.

## Matching

- With `mbid`, the album is fetched from MusicBrainz when it is not already cached. Matching is exact and is the recommended format.
- Without `mbid`, both `title` and `artist` are required. TrackRecord searches MusicBrainz and uses the best result. This can pick a different pressing or a similarly named album, so prefer MBIDs when you have them.
- Cover art, year and primary type come from MusicBrainz. Fields in the CSV take precedence for the entry itself (`rating`, `status`, `review`, `rated_on`, `date_added`, `tags`, `collection`, `favourite_tracks`) and for album genres (`genres`).
- New albums are looked up at MusicBrainz's one-request-per-second limit. A file full of uncached albums can take several minutes; keep the tab open until the summary appears.

## Example

```csv
mbid,title,artist,year,genres,rating,status,rated_on,date_added,collection,review,tags,favourite_tracks
b3e90477-709b-4979-8b5c-dd967f2e9860,In Rainbows,Radiohead,2007,art rock|alternative,3.5,listened,2026-03-12,2026-03-12,owned,A quiet favourite.,art rock|late night,Weird Fishes/Arpeggi|Reckoner
,Blue,Jon Brion,2001,indie pop,4.5,listened,2026-02-01,2026-02-01,,,singer-songwriter,
,Kind of Blue,Miles Davis,1959,jazz,7,listened,2025-11-20,2025-11-20,wanted,,jazz,So What
```

The second row has no MBID, so it is matched by artist and title. The third row is a Desert Island Disk and adds the album to Vinyl Wanted.

## Edge cases

- The five-Desert-Island-Disk cap still applies. Rows beyond the cap are skipped with an error.
- Ratings are validated against the same allowed values as the entry form.
- Imported albums keep MusicBrainz metadata; genres are set from the CSV when provided. Tracklists are fetched automatically in the background per album; a manual fetch is also available on the album page.
- Custom albums (created without MusicBrainz) export with an empty `mbid`. CSV import still matches by MusicBrainz, so custom albums are not re-created by re-importing an export.
- Import does not send anything to ListenBrainz, Lidarr, or other integrations.
