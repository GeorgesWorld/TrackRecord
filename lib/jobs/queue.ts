import "server-only";

import { and, asc, desc, eq, inArray, lt, lte, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { jobs } from "@/lib/db/schema";

const DEFAULT_MAX_ATTEMPTS = 5;
const RETRY_BASE_MS = 15_000;
const RETRY_CAP_MS = 60 * 60 * 1000;
const STALE_LOCK_MS = 10 * 60 * 1000;
const SUCCEEDED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const FAILED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export type JobPayloads = {
  "album.enrich": { albumId: string };
  "lidarr.request-album": { userId: string; albumId: string };
  "subsonic.sync-album": { userId: string; albumId: string };
  "subsonic.sync-playlist": { userId: string };
  "integrations.check-status": { userId: string };
  "discovery.refresh": { userId: string };
  "notifications.digest": { userId: string };
};

export type JobType = keyof JobPayloads;

export type ClaimedJob = {
  id: string;
  type: JobType;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
};

export type EnqueueOptions = {
  dedupeKey?: string;
  runAt?: Date;
  priority?: number;
  maxAttempts?: number;
};

/**
 * Adds work to the durable queue. `dedupeKey` makes the insert a no-op while a
 * pending or running job with the same type and key exists.
 */
export async function enqueueJob<T extends JobType>(
  type: T,
  payload: JobPayloads[T],
  options: EnqueueOptions = {},
): Promise<void> {
  const now = new Date();
  await getDb()
    .insert(jobs)
    .values({
      type,
      payload,
      dedupeKey: options.dedupeKey ?? null,
      priority: options.priority ?? 0,
      runAt: options.runAt ?? now,
      maxAttempts: options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
}

/**
 * Claims up to `limit` due jobs for one worker. The transaction holds row locks
 * until the jobs are marked running, and `SKIP LOCKED` lets other replicas claim
 * different rows instead of waiting.
 */
export async function claimJobs(
  workerId: string,
  limit: number,
): Promise<ClaimedJob[]> {
  if (limit <= 0) return [];

  return getDb().transaction(async (tx) => {
    const rows = await tx
      .select({
        id: jobs.id,
        type: jobs.type,
        payload: jobs.payload,
        attempts: jobs.attempts,
        maxAttempts: jobs.maxAttempts,
      })
      .from(jobs)
      .where(and(eq(jobs.status, "pending"), lte(jobs.runAt, new Date())))
      .orderBy(desc(jobs.priority), asc(jobs.runAt), asc(jobs.createdAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    if (rows.length === 0) return [];

    const now = new Date();
    await tx
      .update(jobs)
      .set({
        status: "running",
        attempts: sql`${jobs.attempts} + 1`,
        lockedAt: now,
        lockedBy: workerId,
        updatedAt: now,
      })
      .where(
        inArray(
          jobs.id,
          rows.map((row) => row.id),
        ),
      );

    return rows.map((row) => ({
      ...row,
      type: row.type as JobType,
      attempts: row.attempts + 1,
    }));
  });
}

export async function completeJob(id: string): Promise<void> {
  const now = new Date();
  await getDb()
    .update(jobs)
    .set({
      status: "succeeded",
      completedAt: now,
      lockedAt: null,
      lockedBy: null,
      lastError: null,
      updatedAt: now,
    })
    .where(eq(jobs.id, id));
}

/** Returns a job to the queue with exponential backoff, or fails it for good. */
export async function failJob(
  job: ClaimedJob,
  message: string,
): Promise<void> {
  const now = new Date();
  const permanent = job.attempts >= job.maxAttempts;
  const delay = Math.min(
    RETRY_CAP_MS,
    RETRY_BASE_MS * 2 ** Math.max(0, job.attempts - 1),
  );

  await getDb()
    .update(jobs)
    .set({
      status: permanent ? "failed" : "pending",
      runAt: permanent ? now : new Date(now.getTime() + delay),
      lastError: message.slice(0, 2000),
      lockedAt: null,
      lockedBy: null,
      updatedAt: now,
    })
    .where(eq(jobs.id, job.id));
}

/**
 * Resets jobs whose worker disappeared, so a crash or redeploy does not leave
 * them running forever. Jobs that used all their attempts are failed.
 */
export async function recoverStaleJobs(): Promise<void> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - STALE_LOCK_MS);

  await getDb()
    .update(jobs)
    .set({
      status: sql`case when ${jobs.attempts} >= ${jobs.maxAttempts} then 'failed' else 'pending' end`,
      lastError: sql`coalesce(${jobs.lastError}, 'Worker stopped before the job finished.')`,
      runAt: now,
      lockedAt: null,
      lockedBy: null,
      updatedAt: now,
    })
    .where(and(eq(jobs.status, "running"), lt(jobs.lockedAt, cutoff)));
}

/** Trims completed jobs; failed jobs are kept longer for admin inspection. */
export async function pruneJobs(): Promise<void> {
  const now = Date.now();
  const db = getDb();

  await db
    .delete(jobs)
    .where(
      and(
        eq(jobs.status, "succeeded"),
        lt(jobs.completedAt, new Date(now - SUCCEEDED_RETENTION_MS)),
      ),
    );

  await db
    .delete(jobs)
    .where(
      and(
        eq(jobs.status, "failed"),
        lt(jobs.updatedAt, new Date(now - FAILED_RETENTION_MS)),
      ),
    );
}

/** Requeues every failed job with a fresh attempt budget. */
export async function requeueFailedJobs(): Promise<void> {
  const now = new Date();
  await getDb()
    .update(jobs)
    .set({
      status: "pending",
      attempts: 0,
      runAt: now,
      lastError: null,
      lockedAt: null,
      lockedBy: null,
      updatedAt: now,
    })
    .where(eq(jobs.status, "failed"));
}
