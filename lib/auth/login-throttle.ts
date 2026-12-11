import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { loginAttempts } from "@/lib/db/schema";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;

export async function getLoginThrottleKey(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  const address =
    forwarded?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip") ||
    "local";

  return createHash("sha256").update(address).digest("hex");
}

export async function isLoginBlocked(key: string): Promise<boolean> {
  const row = await getDb().query.loginAttempts.findFirst({
    where: eq(loginAttempts.key, key),
  });

  return Boolean(row?.blockedUntil && row.blockedUntil.getTime() > Date.now());
}

export async function recordLoginFailure(key: string): Promise<void> {
  const db = getDb();
  const now = new Date();
  const row = await db.query.loginAttempts.findFirst({
    where: eq(loginAttempts.key, key),
  });

  if (!row) {
    await db.insert(loginAttempts).values({
      key,
      failures: 1,
      firstFailedAt: now,
    });
    return;
  }

  const windowExpired =
    row.blockedUntil !== null
      ? row.blockedUntil.getTime() <= now.getTime()
      : now.getTime() - row.firstFailedAt.getTime() > WINDOW_MS;

  const failures = windowExpired ? 1 : row.failures + 1;
  const blockedUntil =
    failures >= MAX_FAILURES ? new Date(now.getTime() + BLOCK_MS) : null;

  await db
    .update(loginAttempts)
    .set({
      failures,
      firstFailedAt: windowExpired ? now : row.firstFailedAt,
      blockedUntil,
    })
    .where(eq(loginAttempts.key, key));
}

export async function clearLoginFailures(key: string): Promise<void> {
  await getDb().delete(loginAttempts).where(eq(loginAttempts.key, key));
}
