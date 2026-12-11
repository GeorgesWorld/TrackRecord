import "server-only";

import { randomUUID } from "node:crypto";

import { handleJob } from "@/lib/jobs/handlers";
import {
  claimJobs,
  completeJob,
  failJob,
  pruneJobs,
  recoverStaleJobs,
  type ClaimedJob,
} from "@/lib/jobs/queue";

const DEFAULT_POLL_MS = 3_000;
const MIN_POLL_MS = 1_000;
const DEFAULT_CONCURRENCY = 3;
const MAX_CONCURRENCY = 10;
const BOOT_DELAY_MS = 3_000;
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;

type WorkerState = {
  boot: ReturnType<typeof setTimeout>;
  interval: ReturnType<typeof setInterval>;
};

const globalForWorker = globalThis as typeof globalThis & {
  __trackrecordJobWorker?: WorkerState;
};

function positiveInt(value: string | undefined, fallback: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(Math.floor(parsed), max);
}

function workerId(): string {
  return `${process.pid}-${randomUUID().slice(0, 8)}`;
}

async function runJob(job: ClaimedJob): Promise<void> {
  try {
    await handleJob(job);
    await completeJob(job.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      `Job ${job.type} (${job.id}) failed on attempt ${job.attempts}/${job.maxAttempts}: ${message}`,
    );
    await failJob(job, message);
  }
}

/**
 * Starts the in-process worker. Jobs live in Postgres, so a restart does not
 * lose work and several app replicas can share the queue safely.
 */
export function startJobWorker(): void {
  if (process.env.WORKER_ENABLED === "false") return;
  if (process.env.WORKER_ENABLED === "0") return;
  if (globalForWorker.__trackrecordJobWorker) return;

  const pollMs = Math.max(
    MIN_POLL_MS,
    positiveInt(process.env.WORKER_POLL_MS, DEFAULT_POLL_MS, 60_000),
  );
  const concurrency = positiveInt(
    process.env.WORKER_CONCURRENCY,
    DEFAULT_CONCURRENCY,
    MAX_CONCURRENCY,
  );
  const id = workerId();

  let ticking = false;
  let lastPrune = 0;

  const tick = async () => {
    if (ticking) return;
    ticking = true;

    try {
      await recoverStaleJobs();

      if (Date.now() - lastPrune > PRUNE_INTERVAL_MS) {
        lastPrune = Date.now();
        await pruneJobs();
      }

      for (;;) {
        const claimed = await claimJobs(id, concurrency);
        if (claimed.length === 0) break;
        await Promise.all(claimed.map(runJob));
      }
    } catch (error) {
      console.error("Job worker tick failed", error);
    } finally {
      ticking = false;
    }
  };

  const run = () => {
    void tick();
  };

  const boot = setTimeout(run, BOOT_DELAY_MS);
  const interval = setInterval(run, pollMs);
  boot.unref?.();
  interval.unref?.();

  globalForWorker.__trackrecordJobWorker = { boot, interval };

    console.log(
      `Job worker started: ${id}, concurrency ${concurrency}, polling every ${pollMs}ms`,
    );
}
