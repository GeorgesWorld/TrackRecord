import "server-only";

import { refreshStaleDiscovery } from "@/lib/discovery";

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;
const MIN_INTERVAL_MS = 10 * 1000;
const BOOT_DELAY_MS = 10 * 1000;

type SchedulerState = {
  boot: ReturnType<typeof setTimeout>;
  interval: ReturnType<typeof setInterval>;
};

const globalForScheduler = globalThis as typeof globalThis & {
  __trackrecordDiscoveryScheduler?: SchedulerState;
};

/**
 * Starts one timer per server process. Every tick refreshes snapshots older
 * than the discovery TTL, so suggestions are warm before Track a Record is
 * opened. The database claim in refreshDiscovery keeps multiple app instances
 * from refreshing the same user twice.
 */
export function startDiscoveryScheduler(): void {
  if (globalForScheduler.__trackrecordDiscoveryScheduler) return;

  const configured = Number(process.env.DISCOVERY_REFRESH_INTERVAL_MS);
  const intervalMs =
    Number.isFinite(configured) && configured >= MIN_INTERVAL_MS
      ? configured
      : DEFAULT_INTERVAL_MS;

  const run = () => {
    void refreshStaleDiscovery().catch((error) => {
      console.error("Scheduled discovery refresh failed", error);
    });
  };

  const boot = setTimeout(run, BOOT_DELAY_MS);
  const interval = setInterval(run, intervalMs);
  boot.unref?.();
  interval.unref?.();

  globalForScheduler.__trackrecordDiscoveryScheduler = { boot, interval };

  console.log(
    `Discovery scheduler started: every ${Math.round(intervalMs / 1000)}s`,
  );
}
