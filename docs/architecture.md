# Architecture

TrackRecord is a single-user, self-hosted music journal. It is a Next.js App Router application with a Postgres database, server-rendered pages, and a small number of client components for interactive forms.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript, strict |
| Styling | Tailwind CSS v4 with CSS custom properties |
| Database | Postgres 16 |
| ORM | Drizzle ORM + drizzle-kit migrations |
| Auth | `scrypt` password hashing, `iron-session` encrypted cookie |
| Metadata | MusicBrainz web service, Cover Art Archive |
| Runtime | Node 22 (Docker image, `output: "standalone"`) |

## Routes

| Route | Purpose |
| --- | --- |
| `/` | My TrackRecord — the home library |
| `/login` | Single-user sign-in (public) |
| `/search` | Track a Record — MusicBrainz search and recommendations |
| `/album/[id]` | Album details, entry form, tracklist, genres |
| `/artist/[mbid]` | Albums in the library by one artist |
| `/settings` | Appearance, home defaults, releases, integrations |
| `/api/search` | Proxied MusicBrainz release-group search |
| `/api/albums` | Cache a release group and return the album row |
| `/api/health` | Database health check (public) |

`proxy.ts` protects every route except `/login`, static assets, and `/api/health`.

## Request flow

1. `proxy.ts` reads the encrypted session cookie. Unauthenticated page requests redirect to `/login?next=…`; API requests return `401`.
2. Pages call `requireUser()` from `lib/auth/session.ts`. This is a second check because proxy matchers can drift, and Server Actions always re-check before writing.
3. Page data comes from `lib/library.ts`, `lib/albums.ts`, or direct Drizzle queries. All queries are scoped to the signed-in user even though the app is single-user.
4. Suggestions come from a per-user `discovery_snapshots` row, so Track a Record renders without calling ListenBrainz or MusicBrainz. A stale or missing snapshot is refreshed after the response with `after()`, and the client polls the route briefly until it lands. An in-process scheduler started from `instrumentation.ts` also refreshes snapshots older than 15 minutes every five minutes, so suggestions stay warm without a page visit.
5. Mutations run as Server Actions in `lib/actions/`, validate input with Zod, write in a transaction where needed, then `revalidatePath()` the affected routes. Best-effort integration work, such as the automatic Lidarr request after an album is tracked, is scheduled with `after()` so the response is not delayed.

## MusicBrainz client

`lib/musicbrainz/client.ts` serialises every request through one promise queue so the whole process never exceeds MusicBrainz's one-request-per-second guideline, including concurrent searches. It retries `429`/`503` responses with exponential backoff, caches search results for five minutes, and aborts requests after 15 seconds. Tracklists are only fetched on demand and stored on the album row.

Cover art is built from the Cover Art Archive release-group URL and rendered through `AlbumCover`, which falls back to initials.

## Auth

- Passwords are hashed with `scrypt` (N=16384, r=8, p=1) and stored as `scrypt:salt:hash`. The colon separator avoids `$` interpolation in `.env` and Docker Compose.
- The browser holds an HTTP-only, SameSite=Lax cookie with a 30-day TTL. Cookies are `Secure` in production unless `SESSION_COOKIE_SECURE=false` is set for plain-HTTP LAN access.
- The account is seeded from `APP_USERNAME`, `APP_EMAIL`, and `APP_PASSWORD_HASH` on login. See [data-model.md](data-model.md#account-seeding) for the current limitations.

## Theming

The palette is monochrome on `#242424` and `#f6f5ef`, with two semantic accents for ratings: pink for Loved and gold for Desert Island Disks. Theme selection is device-local (`localStorage`, key `tr-mode`) and applied by an inline script before first paint to avoid a flash. Light, Dark, and Auto are supported; Auto resolves through `prefers-color-scheme` and follows system changes live.

## Project layout

```text
app/                 routes, layouts, route handlers, Server Actions usage
components/          shared UI, mostly server components
lib/actions/         Server Actions (auth, entries, album metadata, settings, import, integrations)
lib/auth/            password hashing, session config, route helpers
lib/db/              Drizzle client and schema
lib/integrations/    third-party clients such as Lidarr
lib/musicbrainz/     MusicBrainz client and types
lib/discovery.ts     ListenBrainz recommendations and new-release alerts, with the stored snapshot
lib/discovery-scheduler.ts  in-process timer that keeps discovery snapshots warm
lib/settings.ts      account settings defaults and validation
docs/                architecture, data model, terminology, integrations, CSV import, roadmap
instrumentation.ts   starts the discovery scheduler when the server boots
proxy.ts             Next 16 request guard (formerly middleware)
scripts/             maintenance scripts (password hashing)
```

## Conventions

- Server components by default; `"use client"` only for stateful interaction.
- Validate every Server Action input with Zod and return a typed action state.
- User-facing copy follows [terminology.md](terminology.md). Avoid retired terms in UI text.
- Dates are stored as `date` (no timezone) for listened dates and timestamps with timezone for audit fields.
