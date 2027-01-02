# Architecture

TrackRecord is a multi-user, self-hosted music journal. It is a Next.js App Router application with a Postgres database, server-rendered pages, and a small number of client components for interactive forms.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript, strict |
| Styling | Tailwind CSS v4 with CSS custom properties |
| Database | Postgres 16 |
| ORM | Drizzle ORM, a runtime migration runner, and drizzle-kit for generating SQL |
| Auth | `scrypt` password hashing, `iron-session` encrypted cookie |
| Metadata | MusicBrainz web service, Cover Art Archive |
| Runtime | Node 22 (Docker image, `output: "standalone"`) |

## Routes

| Route | Purpose |
| --- | --- |
| `/` | My TrackRecord — the home library |
| `/wall` | Record Wall — full-screen artwork grid and Picture Frame |
| `/login` | Sign in or first-run admin setup (public) |
| `/forgot-password` | Request a password reset link (public) |
| `/reset-password/[token]` | Choose a new password from a reset link (public) |
| `/invite/[token]` | Accept a single-use invitation (public) |
| `/admin` | Admin health, accounts, invitations and backups |
| `/search` | Track a Record — MusicBrainz search and recommendations |
| `/album/new` | Create a custom album and artwork |
| `/album/[id]` | Album details, entry form, tracklist, genres, artwork controls |
| `/artist/[mbid]` | Albums in the library by one artist |
| `/settings` | Appearance, home defaults, releases, integrations |
| `/api/search` | Proxied MusicBrainz release-group search |
| `/api/albums` | Cache a release group and return the album row |
| `/api/album-art/[albumId]` | Serve uploaded artwork to signed-in users |
| `/api/covers/[hash]/[width]` | Resize, cache and serve cover art to signed-in users |
| `/api/admin/backups/[name]` | Download a backup (admin only) |
| `/api/notifications/unsubscribe` | Signed unsubscribe link (public) |
| `/api/health` | Database health check (public) |

`proxy.ts` protects every route except `/login`, `/forgot-password`, `/reset-password/`, `/invite/`, `/api/notifications/unsubscribe`, static assets, and `/api/health`.

## Request flow

1. `proxy.ts` reads the encrypted session cookie. Unauthenticated page requests redirect to `/login?next=…`; API requests return `401`.
2. Pages call `requireUser()` from `lib/auth/session.ts`. This is a second check because proxy matchers can drift, and Server Actions always re-check before writing.
3. Page data comes from `lib/library.ts`, `lib/albums.ts`, or direct Drizzle queries. Every query is scoped to the signed-in user, so accounts share a database without sharing journals.
4. Suggestions come from a per-user `discovery_snapshots` row, so Track a Record renders without calling ListenBrainz or MusicBrainz. A stale or missing snapshot enqueues a `discovery.refresh` job, and the client polls the route briefly until it lands. A scheduler started from `instrumentation.ts` also enqueues refreshes for snapshots older than 15 minutes every five minutes, so suggestions stay warm without a page visit.
5. Mutations run as Server Actions in `lib/actions/`, validate input with Zod, write in a transaction where needed, then `revalidatePath()` the affected routes. Settings preferences and album entry fields auto-save through sequential partial saves with inline status; credential tests, password/email/profile forms and admin actions remain explicit submissions. Best-effort integration work, such as the automatic Lidarr request after an album is tracked, is inserted into the durable job queue and completed by the worker; the response is not delayed. See [jobs.md](jobs.md).
6. The job worker starts from `instrumentation.ts`. It claims pending rows in Postgres with `FOR UPDATE SKIP LOCKED`, runs handlers with retries and exponential backoff, recovers abandoned locks, and prunes completed work.

## MusicBrainz client

`lib/musicbrainz/client.ts` serialises every request through one queue so the whole process never exceeds MusicBrainz's one-request-per-second guideline, including concurrent searches. Interactive requests (search, discography, direct album lookups) take priority over background enrichment and discovery work. Identical in-flight searches are coalesced, and when every caller aborts, the queued or running request is cancelled. It honours `Retry-After` with a shared cooldown, retries `429`/`503` responses up to six times for interactive searches (transport failures retry twice with an 8-second timeout), caches search results for five minutes with a 24-hour stale fallback when MusicBrainz is unavailable, and distinguishes rate-limit, unavailable, timeout and network failures for the UI. Search loads local TrackRecord matches immediately while the album search runs, then loads artist matches separately so album results are never delayed behind artist retries. If MusicBrainz still fails, the local matches remain visible as a fallback. Tracklists are fetched automatically by the background album-enrichment job and stored on the album row; the album page and Record Wall also offer a manual fetch or refresh.

Cover art is built from the Cover Art Archive release-group URL or uploaded artwork and rendered through `AlbumCover` using `next/image` with a custom loader. The loader points to `/api/covers/<source-hash>/<bucket>?src=…`, which validates CAA/archive.org or local uploaded-art sources, fetches the best upstream size, resizes with `sharp` to WebP or AVIF, and serves content-hashed immutable URLs from a disposable filesystem cache (`COVER_CACHE_DIR`, or the `covers_data` volume in Docker). Only near-viewport covers mount their image element, a delayed loading ring replaces the initials placeholder while the image loads, and the initials remain as the error fallback. The Record Wall virtualises its canvas to the visible tile range plus a row/column overscan.

## Auth

- Passwords are hashed with `scrypt` (N=16384, r=8, p=1) and stored as `scrypt:salt:hash`. The colon separator avoids `$` interpolation in `.env` and Docker Compose.
- The browser holds an HTTP-only, SameSite=Lax cookie with a 30-day TTL. Cookies are `Secure` in production unless `SESSION_COOKIE_SECURE=false` is set for plain-HTTP LAN access.
- The first admin is created in the browser from `/login` while the user table is empty. The form creates an admin account transactionally and signs it in; after that, accounts are created in the admin UI or through single-use invite links.
- Roles are `admin` and `user`. `requireAdmin()` guards admin pages and Server Actions, and the last admin cannot be demoted or deleted.
- Sign-in accepts a username or email. Requesting a password reset emails a single-use link hashed into `password_reset_tokens`; links expire after one hour and update the account password in a transaction.
- Lidarr and Subsonic/Navidrome are admin-only. Their Settings blocks, bulk/sync actions and the album-page music-server link are hidden for regular users, and the Server Actions plus automatic sync hooks reject non-admin callers.
- Failed sign-ins are counted per client address in `login_attempts`; five failures block the address for fifteen minutes.
- Integration secrets in `app_settings` are encrypted with AES-256-GCM using a key derived from `SESSION_SECRET` (see [integrations.md](integrations.md#credential-storage)).
- Scheduled `pg_dump` backups and restore are covered in [backups.md](backups.md).
- Durable background jobs are covered in [jobs.md](jobs.md).

## Email

Optional SMTP-backed digests are queued by a scheduler started from `instrumentation.ts` and delivered by the job worker. Preferences live on `app_settings`; `email_log` makes sends idempotent. Messages include signed one-click unsubscribe links, and SMTP credentials stay in the environment. See [notifications.md](notifications.md).

## Record Wall

`/wall` is a client-side full-screen surface. The page loads every library album once (without tags) and the browser applies the same view presets and sort order as My TrackRecord, so filter changes never reload or interrupt the grid. The current filter is mirrored in `/wall?...` with `history.replaceState`.

Device-local preferences live under `tr-wall-prefs`: tile size, Picture Frame grid and interval, pinned bottom controls, and whether the first-run tutorial has been seen. The bottom-only chrome reveals from a bottom hover zone (or the touch handle) and can be pinned. Clicking a cover calls `getWallAlbumDetail` for the entry, tags, sleeve details and cached tracklist; the tracklist itself still uses the existing explicit **Fetch tracklist** action. The paper sleeve is deliberately theme-independent, while the chrome and backdrop follow the active theme. Its front face can flip to a full-size artwork view.

Picture Frame follows the viewport and the albums in the current filter. Fixed grids are only offered when they fit the album count, and Best fit caps its layout. **Borderless** mirrors the Record Wall: full-width square tiles with the bottom row clipped by the viewport. A shuffled deck deals unique covers to the cells, and each interval advances one tile without introducing a duplicate.

## Deployment

The production image is a single Node standalone container. A bundled migration runner applies pending SQL from `drizzle/` before `server.js`, using a Postgres advisory lock and connection retries. `AUTO_MIGRATE=false` skips this for operators running migrations separately. The image includes `pg_dump` for backups and exposes a health check. See [deployment.md](deployment.md).

## Theming

The palette is monochrome on `#242424` and `#f6f5ef`, with two semantic accents for ratings: pink for Loved and gold for Desert Island Disks. Theme selection is device-local (`localStorage`, key `tr-mode`) and applied by an inline script before first paint to avoid a flash. Light, Dark, and Auto are supported; Auto resolves through `prefers-color-scheme` and follows system changes live.

## Project layout

```text
app/                 routes, layouts, route handlers, Server Actions usage
components/          shared UI, mostly server components
components/record-wall/  full-screen Record Wall client surface
lib/actions/         Server Actions (auth, accounts, users, admin backups, entries, album metadata, Record Wall detail, settings, import, integrations)
lib/auth/            password hashing, session config, route helpers, login throttle
lib/backups.ts       scheduled pg_dump backups, retention and safe file lookup
lib/crypto/          AES-256-GCM encryption for stored credentials
lib/email/           SMTP transport, digest generation, templates, scheduler and unsubscribe tokens
lib/db/              Drizzle client and schema
lib/integrations/    third-party clients such as Lidarr
lib/jobs/            durable Postgres job queue, handlers and the worker
lib/musicbrainz/     MusicBrainz client and types
lib/discovery.ts     ListenBrainz recommendations and New Releases, with the stored snapshot
lib/discovery-scheduler.ts  timer that queues discovery refreshes
lib/settings.ts      account settings defaults and validation
docs/                architecture, data model, terminology, integrations, CSV import, backups, jobs, notifications, deployment, roadmap
instrumentation.ts   starts the job worker and discovery/backup/email schedulers when the server boots
proxy.ts             Next 16 request guard (formerly middleware)
scripts/             migration runner, credential encryption
```

## Conventions

- Server components by default; `"use client"` only for stateful interaction.
- Validate every Server Action input with Zod and return a typed action state.
- User-facing copy follows [terminology.md](terminology.md). Avoid retired terms in UI text.
- Dates are stored as `date` (no timezone) for `rated_on` and timestamps with timezone for audit fields. Table view shows Date Added as a UTC calendar date and Last Updated as a full timestamp; its columns are individually collapsible and remembered in browser storage.
