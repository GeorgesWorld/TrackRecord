# Backups and restore

TrackRecord runs a `pg_dump` daily inside the app container and stores custom-format dumps in the `backups_data` Docker volume, mounted at `/app/backups`. The image includes PostgreSQL 18 client tools; `pg_dump` 18 can dump the PostgreSQL 16 server used by the example Compose files and newer PostgreSQL servers.

- Daily copies: last 7.
- Weekly copies (Sundays): last 4.
- Manual copies: last 30.
- Admins can create and download backups from **Admin → Backups**.

Before upgrading the app image, take a manual backup. Migrations run automatically on startup and may change the schema.

Uploaded album artwork is stored in Postgres (`album_art`), so database dumps include it and no separate artwork volume is needed. Resized Cover Art Archive/uploaded cover variants live in the disposable `covers_data` cache volume and are not backed up; they rebuild from the source URLs and uploaded artwork when missing.

## Restore

Restore is deliberately a CLI operation; there is no one-click destructive restore button.

1. Download the chosen `.dump` file from Admin → Backups.
2. Stop the app so it cannot write while the database is restored:

   ```bash
   docker compose stop app
   ```

3. Restore with `pg_restore` from the database container:

   ```bash
   docker compose exec -T db pg_restore \
     -U trackrecord -d trackrecord \
     --clean --if-exists < daily-2026-12-11.dump
   ```

   On PowerShell, pipe the bytes instead:

   ```powershell
   Get-Content -AsByteStream daily-2026-12-11.dump |
     docker compose exec -T db pg_restore -U trackrecord -d trackrecord --clean --if-exists
   ```

4. Start the app again:

   ```bash
   docker compose start app
   ```

5. Sign in and verify albums, settings and integrations. Treat the direct `pg_dump`/`pg_restore` commands as the fallback when the Docker volume itself is lost.

## Secrets

Integration secrets are encrypted with a key derived from `SESSION_SECRET`. A database backup therefore requires the matching `SESSION_SECRET` to decrypt saved credentials. Store the secret with your backups; changing it makes existing encrypted credentials unreadable and they must be re-entered.
