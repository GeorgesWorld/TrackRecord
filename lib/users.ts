import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { users, type User } from "@/lib/db/schema";

let cachedUser: User | undefined;

/**
 * Temporary single-user shim until real auth lands in milestone 6.
 * Seeds the account from the environment on first use.
 */
export async function getDefaultUser(): Promise<User> {
  if (cachedUser) return cachedUser;

  const db = getDb();
  const username = process.env.APP_USERNAME?.trim() || "admin";

  const existing = await db.query.users.findFirst({
    where: eq(users.username, username),
  });
  if (existing) {
    cachedUser = existing;
    return existing;
  }

  const [created] = await db
    .insert(users)
    .values({
      username,
      email: process.env.APP_EMAIL?.trim() || "admin@localhost",
      passwordHash: process.env.APP_PASSWORD_HASH || "unset",
    })
    .onConflictDoNothing()
    .returning();

  const user =
    created ??
    (await db.query.users.findFirst({
      where: eq(users.username, username),
    }));

  if (!user) {
    throw new Error("Could not create the default user");
  }

  cachedUser = user;
  return user;
}
