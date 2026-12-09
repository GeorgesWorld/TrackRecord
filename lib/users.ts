import "server-only";

import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { users, type User } from "@/lib/db/schema";

export class AuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthConfigError";
  }
}

export function getConfiguredUsername(): string {
  return process.env.APP_USERNAME?.trim() || "admin";
}

function getConfiguredEmail(): string | null {
  return process.env.APP_EMAIL?.trim() || null;
}

export function getConfiguredPasswordHash(): string | null {
  return process.env.APP_PASSWORD_HASH?.trim() || null;
}

/**
 * Keeps the single env-configured account in sync with the database.
 *
 * Runs on each login attempt. A newly generated `APP_PASSWORD_HASH` therefore
 * rotates the password without a manual database edit, and an existing user is
 * never recreated or duplicated.
 */
export async function ensureSeedUser(): Promise<User> {
  const db = getDb();
  const username = getConfiguredUsername();
  const configuredEmail = getConfiguredEmail();
  const passwordHash = getConfiguredPasswordHash();

  const existing = await db.query.users.findFirst({
    where: eq(users.username, username),
  });

  if (!existing) {
    if (!passwordHash) {
      throw new AuthConfigError(
        "APP_PASSWORD_HASH is not set. Generate one with `npm run auth:hash` and add it to .env.",
      );
    }

    const [created] = await db
      .insert(users)
      .values({
        username,
        email: configuredEmail ?? "admin@localhost",
        passwordHash,
      })
      .returning();

    if (!created) {
      throw new Error("Could not create the configured user");
    }

    return created;
  }

  const nextEmail = configuredEmail ?? existing.email;
  const nextPasswordHash = passwordHash ?? existing.passwordHash;

  if (
    nextEmail === existing.email &&
    nextPasswordHash === existing.passwordHash
  ) {
    return existing;
  }

  const [updated] = await db
    .update(users)
    .set({ email: nextEmail, passwordHash: nextPasswordHash })
    .where(eq(users.id, existing.id))
    .returning();

  return updated ?? existing;
}

export async function findUserById(id: string): Promise<User | null> {
  const user = await getDb().query.users.findFirst({
    where: eq(users.id, id),
  });
  return user ?? null;
}
