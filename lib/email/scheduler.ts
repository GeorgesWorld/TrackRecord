import "server-only";

import { ne } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { appSettings } from "@/lib/db/schema";
import { isEmailConfigured } from "@/lib/email/config";
import { enqueueJob } from "@/lib/jobs/queue";

const DEFAULT_HOUR_UTC = 8;
const DEFAULT_WEEKLY_DAY = 1;
const TICK_MS = 15 * 60 * 1000;
const BOOT_DELAY_MS = 20 * 1000;

type SchedulerState = {
  boot: ReturnType<typeof setTimeout>;
  interval: ReturnType<typeof setInterval>;
};

const globalForScheduler = globalThis as typeof globalThis & {
  __trackrecordEmailScheduler?: SchedulerState;
};

function boundedInt(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

const digestHour = boundedInt(
  process.env.EMAIL_DIGEST_HOUR_UTC,
  DEFAULT_HOUR_UTC,
  0,
  23,
);
const weeklyDay = boundedInt(
  process.env.EMAIL_WEEKLY_DAY,
  DEFAULT_WEEKLY_DAY,
  0,
  6,
);

let lastRunDate: string | null = null;
let running = false;

async function run(): Promise<void> {
  if (running) return;

  const now = new Date();
  if (now.getUTCHours() < digestHour) return;

  const dateKey = now.toISOString().slice(0, 10);
  if (lastRunDate === dateKey) return;

  running = true;
  try {
    const db = getDb();

    const rows = await db
      .select({
        userId: appSettings.userId,
        frequency: appSettings.emailNotifications,
      })
      .from(appSettings)
      .where(ne(appSettings.emailNotifications, "off"));

    await Promise.all(
      rows.map(async (row) => {
        if (row.frequency === "weekly" && now.getUTCDay() !== weeklyDay) return;

        try {
          await enqueueJob(
            "notifications.digest",
            { userId: row.userId },
            { dedupeKey: `digest:${row.userId}:${dateKey}` },
          );
        } catch (error) {
          console.error("Could not queue email digest", row.userId, error);
        }
      }),
    );

    lastRunDate = dateKey;
  } finally {
    running = false;
  }
}

/**
 * Queues daily and weekly email digests after the configured UTC hour. The
 * durable worker sends them; the digest handler makes repeat runs no-ops.
 */
export function startEmailScheduler(): void {
  if (!isEmailConfigured()) {
    console.log("Email scheduler idle: SMTP is not configured.");
    return;
  }
  if (process.env.EMAIL_SCHEDULER_ENABLED === "false") return;
  if (process.env.EMAIL_SCHEDULER_ENABLED === "0") return;
  if (globalForScheduler.__trackrecordEmailScheduler) return;

  const boot = setTimeout(() => {
    void run().catch((error) => {
      console.error("Email digest scheduler failed", error);
    });
  }, BOOT_DELAY_MS);

  const interval = setInterval(() => {
    void run().catch((error) => {
      console.error("Email digest scheduler failed", error);
    });
  }, TICK_MS);

  boot.unref?.();
  interval.unref?.();
  globalForScheduler.__trackrecordEmailScheduler = { boot, interval };

  console.log(
    `Email scheduler started: digests after ${digestHour}:00 UTC, weekly on day ${weeklyDay}`,
  );
}
