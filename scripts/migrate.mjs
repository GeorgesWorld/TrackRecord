#!/usr/bin/env node
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

try {
  process.loadEnvFile?.(".env");
} catch {
  // .env is optional, especially inside the container where env vars are set.
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("DATABASE_URL is not set; cannot apply migrations.");
  process.exit(1);
}

const migrationsFolder =
  process.env.MIGRATIONS_DIR?.trim() ||
  path.resolve(process.cwd(), "drizzle");

const retries = positiveInt(process.env.MIGRATE_RETRIES, 12);
const retryMs = positiveInt(process.env.MIGRATE_RETRY_MS, 5_000);
const lockId = 2_026_121_401;

function positiveInt(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.floor(parsed);
}

async function applyMigrations() {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });

  try {
    await sql`select pg_advisory_lock(${lockId})`;
    try {
      const db = drizzle(sql);
      await migrate(db, { migrationsFolder });
    } finally {
      await sql`select pg_advisory_unlock(${lockId})`.catch(() => {});
    }
  } finally {
    await sql.end().catch(() => {});
  }
}

for (let attempt = 1; attempt <= retries; attempt += 1) {
  try {
    console.log(`Applying database migrations from ${migrationsFolder}`);
    await applyMigrations();
    console.log("Database migrations complete.");
    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (attempt >= retries) {
      console.error(
        `Migrations failed after ${attempt} attempt${attempt === 1 ? "" : "s"}: ${message}`,
      );
      process.exit(1);
    }

    console.warn(
      `Migration attempt ${attempt}/${retries} failed: ${message}. Retrying in ${retryMs}ms.`,
    );
    await sleep(retryMs);
  }
}
