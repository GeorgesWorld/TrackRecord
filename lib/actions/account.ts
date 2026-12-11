"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { AccountActionState } from "@/lib/actions/types";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getSession, requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  collectionItems,
  dismissedSuggestions,
  discoverySnapshots,
  entries,
  tags,
  users,
} from "@/lib/db/schema";
import { countAdmins } from "@/lib/users";

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 1024;
const MAX_NAME_LENGTH = 80;

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function updateProfile(
  _previousState: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const user = await requireUser();
  const displayName = field(formData, "displayName").slice(0, MAX_NAME_LENGTH);
  const email = field(formData, "email").toLowerCase();

  if (!email || !EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  try {
    await getDb()
      .update(users)
      .set({
        displayName: displayName || user.username,
        email,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
  } catch (error) {
    const message = String(
      error instanceof Error ? error.message : "Could not update the account.",
    );
    if (message.includes("users_email_unique")) {
      return { status: "error", message: "That email is already in use." };
    }
    console.error("Could not update profile", error);
    return { status: "error", message: "Could not update the account." };
  }

  revalidatePath("/settings");
  revalidatePath("/admin");
  return { status: "saved", message: "Profile updated." };
}

export async function changePassword(
  _previousState: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const user = await requireUser();
  const currentPassword = field(formData, "currentPassword");
  const newPassword = typeof formData.get("newPassword") === "string"
    ? String(formData.get("newPassword"))
    : "";
  const confirmPassword = typeof formData.get("confirmPassword") === "string"
    ? String(formData.get("confirmPassword"))
    : "";

  if (!currentPassword) {
    return { status: "error", message: "Enter your current password." };
  }

  if (
    newPassword.length < MIN_PASSWORD_LENGTH ||
    newPassword.length > MAX_PASSWORD_LENGTH
  ) {
    return {
      status: "error",
      message: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
    };
  }

  if (newPassword !== confirmPassword) {
    return { status: "error", message: "The new passwords do not match." };
  }

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    return { status: "error", message: "Current password is incorrect." };
  }

  await getDb()
    .update(users)
    .set({
      passwordHash: await hashPassword(newPassword),
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  return { status: "saved", message: "Password changed." };
}

function confirmed(formData: FormData): boolean {
  return field(formData, "confirmation") === "DELETE";
}

export async function clearAccountData(
  _previousState: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const user = await requireUser();
  if (!confirmed(formData)) {
    return { status: "error", message: "Type DELETE to confirm." };
  }

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(entries).where(eq(entries.userId, user.id));
    await tx.delete(tags).where(eq(tags.userId, user.id));
    await tx.delete(collectionItems).where(eq(collectionItems.userId, user.id));
    await tx
      .delete(discoverySnapshots)
      .where(eq(discoverySnapshots.userId, user.id));
    await tx
      .delete(dismissedSuggestions)
      .where(eq(dismissedSuggestions.userId, user.id));
  });

  revalidatePath("/");
  revalidatePath("/settings");
  revalidatePath("/search");
  return { status: "saved", message: "Journal data cleared." };
}

export async function deleteAccount(
  _previousState: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const user = await requireUser();
  if (!confirmed(formData)) {
    return { status: "error", message: "Type DELETE to confirm." };
  }

  if (user.role === "admin" && (await countAdmins()) <= 1) {
    return {
      status: "error",
      message: "Promote another admin before deleting the last admin account.",
    };
  }

  await getDb().delete(users).where(eq(users.id, user.id));

  const session = await getSession();
  session.destroy();
  redirect("/login");
}
