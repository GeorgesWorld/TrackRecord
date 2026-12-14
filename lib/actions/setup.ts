"use server";

import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";

import type { SetupActionState } from "@/lib/actions/types";
import { hashPassword } from "@/lib/auth/password";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

const SETUP_LOCK_ID = 2_026_121_402;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,31}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 1024;
const MAX_NAME_LENGTH = 80;

class SetupError extends Error {}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function createFirstAdmin(
  _previousState: SetupActionState,
  formData: FormData,
): Promise<SetupActionState> {
  const username = field(formData, "username").toLowerCase();
  const email = field(formData, "email").toLowerCase();
  const displayName = field(formData, "displayName").slice(0, MAX_NAME_LENGTH);
  const password =
    typeof formData.get("password") === "string"
      ? String(formData.get("password"))
      : "";
  const confirmation =
    typeof formData.get("confirmPassword") === "string"
      ? String(formData.get("confirmPassword"))
      : "";

  if (!USERNAME_PATTERN.test(username)) {
    return {
      status: "error",
      message:
        "Username must be 3–32 characters: lowercase letters, numbers, underscores or hyphens.",
    };
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    return {
      status: "error",
      message: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
    };
  }

  if (password !== confirmation) {
    return { status: "error", message: "The passwords do not match." };
  }

  const passwordHash = await hashPassword(password);
  let created: { id: string; username: string } | null = null;

  try {
    created = await getDb().transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(${SETUP_LOCK_ID})`,
      );

      const [row] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(users);

      if ((row?.count ?? 0) > 0) {
        throw new SetupError("setup-complete");
      }

      const [user] = await tx
        .insert(users)
        .values({
          username,
          email,
          displayName: displayName || username,
          role: "admin",
          passwordHash,
        })
        .returning({ id: users.id, username: users.username });

      if (!user) throw new SetupError("create-failed");
      return user;
    });
  } catch (error) {
    const message = String(
      error instanceof Error ? error.message : "Could not create the account.",
    );

    if (message === "setup-complete") {
      return {
        status: "error",
        message: "Setup is already complete. Sign in instead.",
      };
    }

    if (message.includes("users_username_unique")) {
      return { status: "error", message: "That username is already taken." };
    }

    if (message.includes("users_email_unique")) {
      return { status: "error", message: "That email is already in use." };
    }

    console.error("Could not create the first admin", error);
    return { status: "error", message: "Could not create the account." };
  }

  if (!created) {
    return { status: "error", message: "Could not create the account." };
  }

  const session = await getSession();
  session.userId = created.id;
  session.username = created.username;
  await session.save();

  redirect("/");
}
