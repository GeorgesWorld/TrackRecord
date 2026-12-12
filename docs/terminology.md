# Terminology

Canonical user-facing language. Use these terms in UI copy, page titles, documentation, and commit messages. The product is a music journal, not a crate.

| Concept | Use | Notes |
| --- | --- | --- |
| The app | **TrackRecord** | One word, capital T and R |
| Tagline | **Your music journal** | Browser tab, login, metadata |
| Home | **My TrackRecord** | Not "The wall", not "Your library" |
| Adding an album | **Track a Record** | Not "Log an album", not "Add to crate" |
| The library | **your TrackRecord** | Lowercase when mid-sentence |
| Unheard albums | **Listen Later** | DB value remains `want` |
| Physical collection | **In Vinyl Collection** | DB value `owned` |
| Wanted on vinyl | **Vinyl Wanted** | DB value `wanted` |
| Top rating tier | **Desert Island Disk** | Singular "Disk"; plural "Disks" |
| Heart tier | **Loved** | Pink accent |
| Desert island tier | **Desert Island Disk** | Gold accent |
| Vinyl collection | **Vinyl Collection** | |
| Feature grid | **Record Wall** | Full-screen artwork view |
| Ambient wall | **Picture Frame** | Fixed grid; one cover changes each interval |
| Album screens | **Album** | |

## Retired terms

Do not use in UI copy:

- crate, my crate, add to crate
- the wall, your library (as headings)
- log an album, log album
- want to listen
- vested vinyl, disk desired
- island (as a label), island disc

Internal identifiers are not user-facing and can stay: the `want`/`owned`/`wanted` database values and the `WallCard`/`WallFilters` component names. They should be renamed only when there is a concrete maintenance reason.

## Voice

- Calm, first-person, record-shop language: "Track a Record", "My TrackRecord".
- No growth-hack wording and no exclamation marks in UI copy.
- Empty states explain the next action in one sentence.
