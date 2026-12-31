# Deployment

TrackRecord ships as a single container image. The image contains the Next.js server, the background worker, the discovery and email schedulers, `pg_dump` for backups, and a bundled database migration runner.

Images are published to:

```text
ghcr.io/georgesworld/trackrecord
```

## Docker Compose

Use the registry compose file:

```bash
cp .env.example .env
# set POSTGRES_PASSWORD and SESSION_SECRET
docker compose -f docker-compose.ghcr.yml up -d
```

Open <http://localhost:3000>. The first visit shows **Create admin account**; no password hash needs to be generated.

Set `TRACKRECORD_VERSION=v2.0.0` in `.env` to pin a release. If it is omitted, Compose uses `latest`.

To build the same image locally instead of pulling:

```bash
docker compose up -d --build
```

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | yes | Database password. Compose also uses it to derive `DATABASE_URL`. |
| `SESSION_SECRET` | yes | At least 32 characters. Encrypts sessions, integration credentials and unsubscribe links. |
| `APP_URL` | recommended | Public URL used in email links and the email logo. Defaults to `http://localhost:3000`. |
| `SESSION_COOKIE_SECURE` | no | Set `false` for plain-HTTP LAN access. |
| `AUTO_MIGRATE` | no | Defaults to `true`. Set `false` to run migrations separately. |
| `MIGRATE_RETRIES` | no | Database connection attempts before startup fails; default `12`. |
| `MIGRATE_RETRY_MS` | no | Delay between attempts; default `5000`. |
| `SMTP_*` | no | Email delivery; see [notifications.md](notifications.md). |
| `EMAIL_*` | no | Digest scheduling; see [notifications.md](notifications.md). |
| `WORKER_*` | no | Background worker tuning; see [jobs.md](jobs.md). |

`DATABASE_URL` is constructed inside Compose. Set it explicitly only for bare `docker run`, an external database, or local development:

```text
postgres://trackrecord:password@host:5432/trackrecord
```

The database name and user are `trackrecord` in the supplied Compose files. For an external Postgres, create that database and user, or provide a complete `DATABASE_URL`.

## First run and accounts

- The first visit creates the administrator account in the browser.
- Existing databases skip setup automatically.
- Further accounts are created from **Admin**, or with single-use invitation links.
- Lost passwords are reset through **Forgot password?** on the sign-in page. The link is single-use, expires after 60 minutes, and requires SMTP to be configured. Signed-in users can change their password in Settings.

## Migrations

Migrations run before the server starts on every normal container start:

```text
Running database migrations before startup...
Applying database migrations from /app/drizzle
Database migrations complete.
```

A Postgres advisory lock serialises concurrent starts, so rolling restarts and several replicas are safe. If the database is not ready, the runner retries. If migrations fail, the container exits instead of serving a mismatched schema.

To run them manually:

```bash
docker compose exec app node migrate.mjs
```

To disable automatic migrations:

```bash
AUTO_MIGRATE=false
```

Then run `node migrate.mjs` (or an equivalent one-shot job) before starting the new image.

## Upgrades

1. Take a backup from **Admin → Backups**, or run `pg_dump` manually.
2. Update `TRACKRECORD_VERSION` or pull `latest`.
3. Recreate the app container:

   ```bash
   docker compose -f docker-compose.ghcr.yml pull
   docker compose -f docker-compose.ghcr.yml up -d
   ```

Migrations run automatically. The `db_data`, `backups_data` and disposable `covers_data` cache volumes are preserved.

## Image tags

| Tag | Meaning |
| --- | --- |
| `v2.0.0` | Exact release. |
| `2.0` | Latest patch in the 2.0 line. |
| `latest` | Latest release. |
| `edge` | Latest commit on `main`; may be unreleased. |
| `sha-<short>` | Immutable commit build. |

Images are built for `linux/amd64` and `linux/arm64`.

GHCR packages are private on first publish by default. Set the package visibility to public in the repository's package settings if anonymous pulls are wanted; otherwise run `docker login ghcr.io` first.

## Bare Docker

```bash
docker run -d \
  --name trackrecord \
  -p 3000:3000 \
  -v trackrecord-backups:/app/backups \
  -v trackrecord-covers:/app/cover-cache \
  -e DATABASE_URL=postgres://trackrecord:password@db-host:5432/trackrecord \
  -e SESSION_SECRET="$(openssl rand -hex 32)" \
  -e APP_URL=https://music.example.com \
  ghcr.io/georgesworld/trackrecord:v2.0.0
```

Use a managed Postgres or a separate database container. The image does not include Postgres. The cover cache volume is optional; without it, resized covers are rebuilt inside the container after each replacement. Set `COVER_CACHE_DIR` or `COVER_CACHE_MAX_MB` to change the cache location or cap (default 512 MB).

## Backups and restore

See [backups.md](backups.md). The app image includes `pg_dump`/`pg_restore` (PostgreSQL 18 client, compatible with the PostgreSQL 16 server used in the examples and newer PostgreSQL servers).

## Reverse proxy and TLS

Terminate TLS at a reverse proxy or load balancer and set `APP_URL` to the public address. Keep `SESSION_COOKIE_SECURE` at its default when serving HTTPS. Detailed proxy examples and production hardening are tracked separately in the roadmap.
