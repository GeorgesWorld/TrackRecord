import { readFileSync } from "node:fs";

/**
 * Reads a secret from `<NAME>_FILE` when set (Docker/Kubernetes secrets), while
 * preserving the existing environment-variable behaviour as a fallback.
 */
export function readSecret(name: string): string | undefined {
  const filePath = process.env[`${name}_FILE`]?.trim();
  if (filePath) {
    return readFileSync(filePath, "utf8").replace(/[\r\n]+$/, "");
  }
  return process.env[name];
}

export function readTrimmedSecret(name: string): string | undefined {
  return readSecret(name)?.trim();
}

/**
 * Builds the database URL from `DATABASE_PASSWORD` / `DATABASE_PASSWORD_FILE`
 * when present, otherwise uses `DATABASE_URL` / `DATABASE_URL_FILE`.
 */
export function getDatabaseUrl(): string | undefined {
  const password = readSecret("DATABASE_PASSWORD");
  if (password !== undefined) {
    const host = process.env.DATABASE_HOST?.trim() || "db";
    const port = process.env.DATABASE_PORT?.trim() || "5432";
    const user = process.env.DATABASE_USER?.trim() || "trackrecord";
    const database = process.env.DATABASE_NAME?.trim() || "trackrecord";
    return `postgres://${encodeURIComponent(user)}:${encodeURIComponent(
      password,
    )}@${host}:${port}/${encodeURIComponent(database)}`;
  }

  return readTrimmedSecret("DATABASE_URL");
}
