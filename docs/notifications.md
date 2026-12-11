# Email notifications

TrackRecord can send optional digest emails with new releases from artists you rate highly and reminders for albums you listened to but have not rated. Email is off by default, per account.

Delivery uses SMTP; nothing is sent until the administrator configures a relay.

## Configuration

Set these in `.env` (Docker Compose passes them through to the app):

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | Public base URL used in email links. Set this to your real address. |
| `SMTP_HOST` | — | SMTP relay hostname. Email is disabled without it. |
| `SMTP_PORT` | `587` | SMTP port. |
| `SMTP_SECURE` | port 465 | `true` for implicit TLS, usually port 465. StartTLS on 587 uses `false`. |
| `SMTP_USER` | — | Optional SMTP username. |
| `SMTP_PASSWORD` | — | Optional SMTP password. |
| `SMTP_FROM` | — | From header, for example `TrackRecord <notifications@example.com>`. Required. |
| `SMTP_REPLY_TO` | — | Optional Reply-To address. |
| `EMAIL_DIGEST_HOUR_UTC` | `8` | Digests are queued at or after this UTC hour. |
| `EMAIL_WEEKLY_DAY` | `1` | Weekly digest day, `0` = Sunday … `6` = Saturday. |
| `EMAIL_SCHEDULER_ENABLED` | `true` | Set `false` to stop queuing digests without removing SMTP. |

Example:

```bash
APP_URL=https://music.example.com
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=trackrecord
SMTP_PASSWORD=your-smtp-password
SMTP_FROM=TrackRecord <notifications@example.com>
```

Admin → Health shows whether email is configured and how many messages were sent in the last seven days. Settings → Email notifications has a **Send test email** button for any signed-in account.

## Preferences

Each account chooses:

- **Off**, **Daily digest** or **Weekly digest (Mondays)**.
- Whether to include **new releases** from artists they rate highly.
- Whether to include **rating prompts** for albums they listened to but have not rated.

Preferences are stored on `app_settings` and can be changed at any time. Turning notifications off does not delete the delivery history.

## What is sent

A digest includes only sections with content:

- **New releases from artists you love.** Built from the same release alerts as Track a Record: artists at or above the account's release threshold, within the configured release window, excluding albums already tracked or hidden. The snapshot is refreshed first when it is stale, so a digest is not built from old data.
- **Waiting for your rating.** Up to six listened entries with no rating, most recent listening date first.

Each new release is emailed at most once per account. A rating prompt is sent at most once per album; after that the album is left alone until the user rates it. Digests with nothing new are marked as handled without sending mail, so the scheduler does not retry them all day.

## Scheduling and delivery

An in-process scheduler started from `instrumentation.ts` queues a durable `notifications.digest` job for each opted-in account at or after the configured UTC hour. Weekly accounts are only queued on `EMAIL_WEEKLY_DAY`.

The job worker sends the mail and retries failures with the normal queue backoff. Sending is idempotent per UTC date: if the app restarts, the scheduler can queue again, but the digest handler sees the existing `email_log` marker and does nothing. Multiple app replicas are safe.

Delivery history lives in `email_log`: one row per digest date, new release, prompted album and delivered message. The log is kept until the account is deleted and is not included in CSV export.

## Unsubscribe

Every email includes a signed unsubscribe link and `List-Unsubscribe` headers for one-click unsubscribe in supporting clients. The link works without signing in and turns email notifications off for that account. Tokens are HMACs derived from `SESSION_SECRET`; rotating the secret invalidates links in previously delivered mail, and users can still unsubscribe from Settings.

The unsubscribe endpoint is public so mail clients can reach it: `/api/notifications/unsubscribe`.

## Security notes

- SMTP credentials live only in environment variables and are never stored in the database or returned to the browser.
- Email addresses are not verified. A user can set any address in Settings; test delivery is the way to confirm it.
- The app does not log message bodies or SMTP credentials. Delivery failures are recorded on the job as a short error and in the server log.
- Plain HTTP deployments should set `APP_URL` to the address users actually use; otherwise links in email point at `localhost`.

## Testing with Mailpit

For local testing, run a catch-all SMTP server such as Mailpit:

```bash
docker run -d --name trackrecord-mailpit -p 8025:8025 -p 1025:1025 axllent/mailpit
```

Then set:

```bash
APP_URL=http://localhost:3000
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_FROM=TrackRecord <notifications@trackrecord.local>
```

Open <http://localhost:8025> to read the captured mail. Remove the SMTP variables when finished so the scheduler does not keep trying to reach a stopped test server.
