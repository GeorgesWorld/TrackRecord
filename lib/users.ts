import "server-only";

import { eq, or, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { users, type User } from "@/lib/db/schema";

export class AuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthConfigError";
  }
}

export function getConfiguredUsername(): string {
  return process.env.APP_USERNAME?.trim().toLowerCase() || "admin";
}

function getConfiguredEmail(): string | null {
  return process.env.APP_EMAIL?.trim().toLowerCase() || null;
}

export function getConfiguredPasswordHash(): string | null {
  return process.env.APP_PASSWORD_HASH?.trim() || null;
}

/**
 * Creates the first admin only when the user table is empty. After bootstrap,
 * the database is the source of truth and environment values are ignored, so
 * account edits are not overwritten on the next sign-in.
 */
export async function ensureBootstrapAdmin(): Promise<void> {
  const db = getDb();
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users);

  if ((row?.count ?? 0) > 0) return;

  const passwordHash = getConfiguredPasswordHash();
  if (!passwordHash) {
    throw new AuthConfigError(
      "APP_PASSWORD_HASH is not set. Generate one with `npm run auth:hash` and add it to .env.",
    );
  }

  const username = getConfiguredUsername();
  await db.insert(users).values({
    username,
    email: getConfiguredEmail() ?? "admin@localhost",
    displayName: username,
    role: "admin",
    passwordHash,
  });
}

export async function findUserByLogin(login: string): Promise<User | null> {
  const normalized = login.trim().toLowerCase();
  if (!normalized) return null;

  const user = await getDb().query.users.findFirst({
    where: or(
      sql`lower(${users.username}) = ${normalized}`,
      sql`lower(${users.email}) = ${normalized}`,
    ),
  });

  return user ?? null;
}

export async function countAdmins(): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .where(eq(users.role, "admin"));
  return row?.count ?? 0;
}

/** Media-server integrations (Lidarr, Subsonic) are admin-only. */
export async function isAdminUser(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row?.role === "admin";
}

export async function findUserById(id: string): Promise<User | null> {
  const user = await getDb().query.users.findFirst({
    where: eq(users.id, id),
  });
  return user ?? null;
}
