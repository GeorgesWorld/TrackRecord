# Background jobs

Best-effort integration work runs through a durable Postgres queue instead of `after()` callbacks. Jobs survive restarts, are retried with backoff, and can be shared safely by multiple app instances.

## Job types

| Type | Enqueued by | Work |
| --- | --- | --- |
| `album.enrich` | Saving an album's first entry, CSV import, or opening a Record Wall sleeve with missing details | Fetches the representative release's tracklist, label, catalog number and artwork credits once, then caches them on the album. |
| `lidarr.request-album` | Saving an album's first entry, or CSV import | Requests the album in Lidarr. Admin-only; missing credentials are a no-op. |
| `subsonic.sync-album` | Saving or importing an entry | Pushes the album rating and favourite-track stars to Subsonic/Navidrome when sync is enabled. Admin-only. |
| `subsonic.sync-playlist` | Any change to the Listen Later list, enabling the option, or Sync now | Rebuilds the `Listen Later` playlist in album order. Admin-only. |
| `integrations.check-status` | Saving Lidarr/Subsonic settings, Refresh in Settings, or missing cached results | Checks every library album against configured integrations for completeness summaries. Admin-only. |
| `discovery.refresh` | Track a Record when the snapshot is stale, settings changes, and the scheduled discovery tick | Rebuilds the user's ListenBrainz recommendations and New Release snapshot. |
| `notifications.digest` | The email scheduler on opted-in accounts | Sends the daily or weekly new-release digest and records delivery in `email_log`. |

Enqueue points await a single fast insert, then return; the worker performs the network work.

## Lifecycle

1. **Enqueue:** insert a `pending` row, optionally with a dedupe key.
2. **Claim:** the worker opens a transaction, selects due rows with `FOR UPDATE SKIP LOCKED`, and marks them `running` while incrementing `attempts`.
3. **Success:** mark `succeeded` and set `completed_at`.
4. **Failure:** return to `pending` with exponential backoff (15 seconds, doubling, capped at one hour) until `max_attempts` (default 5) is reached, then mark `failed` with `last_error`.
5. **Stale recovery:** a `running` row locked for more than ten minutes is treated as abandoned by a crashed worker. It is reset to `pending`, or failed if it has no attempts left.
6. **Retention:** succeeded jobs are deleted after 7 days; failed jobs are kept for 30 days for inspection.

### Deduplication

A partial unique index on `(type, dedupe_key)` covers `pending` and `running` rows only. Enqueue inserts use `ON CONFLICT DO NOTHING`, so repeated page loads or duplicate entry saves do not create duplicate work. Keys include the account and resource, for example `lidarr:<userId>:<albumId>`, `album-enrich:<albumId>` and `discovery:<userId>`. A new job can be queued after the previous one finishes or fails for good.

## Worker

The worker starts from `instrumentation.ts` in the Node runtime, in the same process as the web app:

```text
Job worker started: 1234-ab12cd34, concurrency 3, polling every 3000ms
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `WORKER_ENABLED` | `true` | Set to `false` or `0` to stop claiming jobs in this process. |
| `WORKER_CONCURRENCY` | `3` | Jobs executed in parallel per process (1–10). |
| `WORKER_POLL_MS` | `3000` | Queue poll interval (minimum 1000 ms). |

Because claims use `SKIP LOCKED`, running several app replicas is safe: each job is executed once. Running the worker in-process keeps the deployment to one container; if integration traffic ever competes with page rendering, the same queue can be drained by a separate process without schema changes.

## Admin controls

**Admin → Health** shows queued, running and failed counts. When any job has failed, up to five failures with their last error appear below the health cards, along with **Retry failed jobs**, which resets the attempt count and requeues every failed job. Retry prompts no confirmation; it is idempotent because handlers re-check current settings and roles.

## Notes

- Jobs reference users and albums in their JSON payload. A deleted account's queued jobs become no-ops and are pruned normally.
- Lidarr and Subsonic jobs re-check the admin role at execution time, so demoting an account stops previously queued integration work.
- Discovery refreshes keep their own `discovery_snapshots.refreshing_since` claim as a second guard, so duplicate jobs cannot rebuild the same snapshot simultaneously.
- The queue is operational state, not user data; it is not included in CSV export.
