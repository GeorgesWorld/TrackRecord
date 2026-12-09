# TrackRecord
A selfhosted Letterboxd/Goodreads for music with clean visuals-first UI. (Disclaimer: Vibecoded 🤖)

TrackRecord is an album focussed music player client that displays your digital and physical music collections as a dynamic interactive 'wall' that can be made into desktop wallpapers and even posters. Organise, sort and rate your collection much like you would books and films on GoodReads or Letterboxd. The app is designed as a complimentary visual aid to your usual music service.


## Planned Features 

- Album Wall - Interactive album cover grid 
  - Albums flip periodically to slowly change
  - Can be sorted and filtered
  -   rating, scrobble frequency, date range etc.
  - Hover over albums to hear preview
  - Click on albums to see info and play tracks
  - Live wallpaper for Linux & Windows
  - Mobile UI
  - Tablet UI for standalone streamers
  - Crate view for browsing Alphabetically/Artist/Genre
  - Similar to: https://listenbrainz.org/explore/art-creator
- Music Release Tracking and Rating
  - Listen List
    - Listen Later
    - Rating 1-5, loved, DID (loved and DID also get 5 stars)
  - Desert Island Disks and Favourite Tracks
  - New release alerts from followed artists
  - ListenBrainz Integration for rating prompt
- Integration with local music library, ListenBrainz/Last.FM, Navidrome and Lidarr for requesting new files as well as youtube/soundcloud for previewing albums that are not in library
- Vinyl Collection Manager and Discogs integration - toggle vested/owned desired/wanted
## Potential Features
- Links to Spotify/Apple for use without local MP3s
- Genre map (like obsidian graph view)
- Shuffle algorithms based on mood



## Pages

### Your Track Record

### Record Wall

### Add a Record




## Docker Install

Requires Docker with Compose v2.

```bash
cp .env.example .env
# set SESSION_SECRET (32+ chars) and APP_EMAIL, then generate a password hash:
npm run auth:hash -- "your password"
# paste the output into APP_PASSWORD_HASH in .env
docker compose up -d --build
```

The app runs at <http://localhost:3000>. The database lives in the `db_data` volume and migrations are applied by the `migrate` service before the app starts.

On the first sign-in the single account is created from `APP_USERNAME`, `APP_EMAIL` and `APP_PASSWORD_HASH`. Changing the hash in `.env` and signing in again rotates the password.

Check it is alive at <http://localhost:3000/api/health>.

## Local Development

Requires Node 22+ and Postgres 16 (the compose `db` service is fine).

```bash
npm install
cp .env.example .env
npm run auth:hash -- "your password"
# paste the output into APP_PASSWORD_HASH in .env
npm run db:migrate
npm run dev
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run db:generate` | generate a migration from schema changes |
| `npm run db:migrate` | apply pending migrations |
| `npm run db:studio` | Drizzle Studio |
| `npm run auth:hash` | generate an `APP_PASSWORD_HASH` value |

## Authentication

TrackRecord is single-user. Passwords are hashed with `scrypt` from `node:crypto` and stored as `scrypt:salt:hash`; the browser holds an encrypted, HTTP-only session cookie managed by `iron-session`. `proxy.ts` (Next 16's renamed middleware) protects the app pages and API routes, and the Server Functions check the session again before writing.

The colon separator keeps the hash safe in `.env` files and Docker Compose, where `$` means variable interpolation. To rotate the password, generate a new hash with `npm run auth:hash`, update `.env`, and sign in once; the stored hash is refreshed automatically.

The email address from `APP_EMAIL` is stored for future notifications, but nothing is sent in v1. Sessions last 30 days and are ended with the **Log out** control in the header.

Cookies are `Secure` in production, which works on `localhost`. If you serve the app over plain HTTP on a LAN address, set `SESSION_COOKIE_SECURE=false` in `.env`.

## Theme

TrackRecord uses a monochrome dark/light theme built on `#242424` (black) and `#f6f5ef` (white). Use the Light/Dark control in the header; the choice is saved in the browser and applied before first paint.

## Brand

The site header uses the tag-free TrackRecord wordmark, tinted to the active theme via a CSS mask (`public/brand/wordmark.png`). Source exports live in `assets/`. The favicon and Apple touch icon are generated from `assets/favicon.png` into `app/icon.png` and `app/apple-icon.png`. Headings use Baloo 2 and body/UI text uses Quicksand, with system fallbacks.

## Status

- **Milestone 1 (foundation):** Next.js scaffold, dark art-first theme, full database schema, Docker Compose and health check.
- **Milestone 2 (metadata):** MusicBrainz search with a 1 req/sec queue and retries, `/api/search`, on-demand album caching via `/api/albums`, cover art with an initials fallback, and the `/search` page.
- **Milestone 3 (entries):** album pages, log/edit/delete entries, half-star ratings plus heart and desert island tiers, review, listened date, up to three favourite tracks, tags, and a separate record-collection tracker (`Vested vinyl` / `Disk desired`).
- **Milestone 4 (wall):** the home page is now the wall — cover grid with filters for listened / want to listen / loved / desert island / vested vinyl / disk desired, tag filtering, sorting by recent / rating / artist / year, and a desert-island counter.
- **Milestone 5 (metadata):** genre chip editor with MusicBrainz auto-fill, on-demand tracklist fetching with cached results, refresh-from-MusicBrainz for album details, and favourite-track suggestions from the tracklist.
- **Milestone 6 (auth):** single-user password sign-in with scrypt hashing and encrypted session cookies, a `proxy.ts` guard for pages and APIs, logout in the header, and the `npm run auth:hash` helper.
- **Theme:** monochrome dark/light palette, saved header toggle, monochrome wall placeholders, cover fallbacks and status colours.
- **Brand:** tag-free wordmark, matching favicon and Apple touch icon, plus Baloo 2 headings and Quicksand UI text.