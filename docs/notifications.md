# Email notifications

TrackRecord can send optional new-release digests: recent albums from artists you rate highly that are not already in your journal. Email is off by default, per account.

Delivery uses SMTP; nothing is sent until the administrator configures a relay.

## Configuration

Set these in `.env` (Docker Compose passes them through to the app):

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | Public base URL used in email links and the header logo. Set this to your real address. |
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

Each account chooses **Off**, **Daily digest** or **Weekly digest (Mondays)**. Preferences are stored on `app_settings` and can be changed at any time. Turning notifications off does not delete the delivery history.

## What is sent

The digest contains up to six new releases by artists at or above the account's release threshold, within the configured release window. Albums already tracked or hidden are excluded. The discovery snapshot is refreshed first when it is stale, so a digest is not built from old data.

Each release is emailed at most once per account. A digest with no new releases is marked as handled without sending mail, so the scheduler does not retry it all day.

There are no rating reminders or other content types: a listened entry is always rated, so there is no unrated-listened state to prompt about.

## Password reset emails

**Forgot password?** on the sign-in page sends a single-use reset link to the account email. The link is valid for 60 minutes, is stored only as a SHA-256 hash in `password_reset_tokens`, and updates the password in a transaction. The response is always generic so the form does not reveal whether an email is registered, and repeat requests for the same account are held off for 60 seconds. Password reset is unavailable when SMTP is not configured.

## Scheduling and delivery

An in-process scheduler started from `instrumentation.ts` queues a durable `notifications.digest` job for each opted-in account at or after the configured UTC hour. Weekly accounts are only queued on `EMAIL_WEEKLY_DAY`.

The job worker sends the mail and retries failures with the normal queue backoff. Sending is idempotent per UTC date: if the app restarts, the scheduler can queue again, but the digest handler sees the existing `email_log` marker and does nothing. Multiple app replicas are safe.

Delivery history lives in `email_log`: one row per digest date, new release and delivered message. The log is kept until the account is deleted and is not included in CSV export.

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
