"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";

import type { PasswordResetActionState } from "@/lib/actions/types";
import { hashPassword } from "@/lib/auth/password";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  PASSWORD_RESET_TTL_MS,
} from "@/lib/auth/password-reset";
import { getDb } from "@/lib/db/client";
import { passwordResetTokens, users } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email/client";
import { getAppUrl, isEmailConfigured } from "@/lib/email/config";
import { renderPasswordResetEmail } from "@/lib/email/templates";
import { findUserByEmail } from "@/lib/users";

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const RESET_COOLDOWN_MS = 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 1024;
const GENERIC_SENT =
  "If an account exists for that email, a reset link has been sent.";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function requestPasswordReset(
  _previousState: PasswordResetActionState,
  formData: FormData,
): Promise<PasswordResetActionState> {
  const email = field(formData, "email").toLowerCase();

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  if (!isEmailConfigured()) {
    return {
      status: "error",
      message:
        "Password reset is not available because email delivery is not configured. Contact the administrator.",
    };
  }

  const user = await findUserByEmail(email);
  if (!user) {
    return { status: "sent", message: GENERIC_SENT };
  }

  const db = getDb();
  const recent = await db
    .select({ id: passwordResetTokens.id })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.userId, user.id),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.createdAt, new Date(Date.now() - RESET_COOLDOWN_MS)),
      ),
    )
    .limit(1);

  if (recent.length > 0) {
    return { status: "sent", message: GENERIC_SENT };
  }

  const { token, tokenHash, expiresAt } = createPasswordResetToken();
  const resetUrl = `${getAppUrl()}/reset-password/${encodeURIComponent(token)}`;

  await db
    .delete(passwordResetTokens)
    .where(eq(passwordResetTokens.userId, user.id));
  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  try {
    const rendered = renderPasswordResetEmail({
      username: user.displayName ?? user.username,
      resetUrl,
      appUrl: getAppUrl(),
      expiresMinutes: Math.round(PASSWORD_RESET_TTL_MS / 60_000),
    });

    await sendEmail({
      to: user.email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });
  } catch (error) {
    console.error("Could not send password reset email", error);
    await db
      .delete(passwordResetTokens)
      .where(eq(passwordResetTokens.tokenHash, tokenHash));
  }

  return { status: "sent", message: GENERIC_SENT };
}

export async function resetPassword(
  _previousState: PasswordResetActionState,
  formData: FormData,
): Promise<PasswordResetActionState> {
  const token = field(formData, "token");
  const password =
    typeof formData.get("password") === "string"
      ? String(formData.get("password"))
      : "";
  const confirmation =
    typeof formData.get("confirmPassword") === "string"
      ? String(formData.get("confirmPassword"))
      : "";

  if (!token) {
    return {
      status: "error",
      message: "This reset link is invalid or has expired. Request a new one.",
    };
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

  const tokenHash = hashPasswordResetToken(token);
  const passwordHash = await hashPassword(password);
  const db = getDb();

  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.tokenHash, tokenHash),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, new Date()),
          ),
        )
        .for("update")
        .limit(1);

      if (!row) throw new Error("invalid-token");

      await tx
        .update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, row.userId));

      await tx
        .delete(passwordResetTokens)
        .where(eq(passwordResetTokens.userId, row.userId));
    });
  } catch (error) {
    const message = String(
      error instanceof Error ? error.message : "reset-failed",
    );
    if (message === "invalid-token") {
      return {
        status: "error",
        message:
          "This reset link is invalid or has expired. Request a new one.",
      };
    }
    console.error("Could not reset password", error);
    return {
      status: "error",
      message: "Could not update your password. Try again later.",
    };
  }

  redirect("/login?reset=1");
}
