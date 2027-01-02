import "server-only";

import { execFile } from "node:child_process";
import { mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { getDatabaseUrl } from "@/lib/secrets";

const execFileAsync = promisify(execFile);

export type BackupKind = "daily" | "weekly" | "manual";

export type BackupFile = {
  name: string;
  size: number;
  createdAt: Date;
};

const BACKUP_DIR =
  process.env.BACKUP_DIR?.trim() || path.join(process.cwd(), "backups");
const DAILY_RETENTION = 7;
const WEEKLY_RETENTION = 4;
const MANUAL_RETENTION = 30;
const BACKUP_PATTERN =
  /^(daily|weekly|manual)-\d{4}-\d{2}-\d{2}(?:-\d+)?\.dump$/;

function isoDate(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

async function ensureBackupDir(): Promise<void> {
  await mkdir(BACKUP_DIR, { recursive: true });
}

export function backupPath(name: string): string | null {
  if (!BACKUP_PATTERN.test(name)) return null;
  return path.join(/*turbopackIgnore: true*/ BACKUP_DIR, name);
}

export async function listBackups(): Promise<BackupFile[]> {
  try {
    const names = (await readdir(/*turbopackIgnore: true*/ BACKUP_DIR)).filter(
      (name) => BACKUP_PATTERN.test(name),
    );
    const files = await Promise.all(
      names.map(async (name) => {
        const info = await stat(
          path.join(/*turbopackIgnore: true*/ BACKUP_DIR, name),
        );
        return {
          name,
          size: info.size,
          createdAt: info.mtime,
        };
      }),
    );

    return files.sort(
      (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
    );
  } catch {
    return [];
  }
}

async function pruneBackups(): Promise<void> {
  const files = await listBackups();

  for (const [kind, keep] of [
    ["daily", DAILY_RETENTION],
    ["weekly", WEEKLY_RETENTION],
    ["manual", MANUAL_RETENTION],
  ] as const) {
    const matching = files.filter((file) => file.name.startsWith(`${kind}-`));
    for (const file of matching.slice(keep)) {
      await unlink(
        path.join(/*turbopackIgnore: true*/ BACKUP_DIR, file.name),
      ).catch(() => undefined);
    }
  }
}

/**
 * Runs pg_dump inside the app container. The database URL is passed as a
 * process argument, never logged; failures are reported generically.
 */
export async function createBackup(
  kind: BackupKind = "manual",
): Promise<{ ok: true; name: string } | { ok: false; message: string }> {
  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl) {
    return { ok: false, message: "DATABASE_URL is not configured." };
  }

  const date = isoDate();
  const suffix = kind === "manual" ? `-${Date.now()}` : "";
  const name = `${kind}-${date}${suffix}.dump`;
  const target = path.join(BACKUP_DIR, name);
  const partial = `${target}.partial`;

  try {
    await ensureBackupDir();
    if (kind !== "manual") {
      const existing = await listBackups();
      if (existing.some((file) => file.name === name)) {
        return { ok: true, name };
      }
    }

    await unlink(partial).catch(() => undefined);
    await execFileAsync(
      process.env.PG_DUMP_PATH?.trim() || "pg_dump",
      ["--format=custom", `--file=${partial}`, "--dbname", databaseUrl],
      { timeout: 120_000 },
    );
    await rename(partial, target);
    await pruneBackups();
    return { ok: true, name };
  } catch (error) {
    const stderr =
      typeof error === "object" &&
      error !== null &&
      "stderr" in error &&
      typeof error.stderr === "string"
        ? error.stderr.trim()
        : "";
    console.error(
      `Database backup failed${stderr ? `: ${stderr}` : ""}`,
    );
    await unlink(partial).catch(() => undefined);
    return {
      ok: false,
      message:
        "Could not create the backup. Check that pg_dump is available and the backup directory is writable.",
    };
  }
}

let backupTimer: ReturnType<typeof setInterval> | undefined;
let backupBoot: ReturnType<typeof setTimeout> | undefined;

async function runScheduledBackups(): Promise<void> {
  await createBackup("daily");

  if (new Date().getUTCDay() === 0) {
    await createBackup("weekly");
  }
}

/** One timer per process; daily backup, weekly on Sundays. Production only. */
export function startBackupScheduler(): void {
  if (process.env.NODE_ENV !== "production") return;

  const globalState = globalThis as typeof globalThis & {
    __trackrecordBackupScheduler?: boolean;
  };
  if (globalState.__trackrecordBackupScheduler) return;
  globalState.__trackrecordBackupScheduler = true;

  backupBoot = setTimeout(() => {
    void runScheduledBackups();
  }, 30_000);
  backupTimer = setInterval(() => {
    void runScheduledBackups();
  }, 6 * 60 * 60 * 1000);

  backupBoot.unref?.();
  backupTimer.unref?.();
}
