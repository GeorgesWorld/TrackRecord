"use server";

import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { AdminActionState } from "@/lib/actions/types";
import { hashPassword } from "@/lib/auth/password";
import { getSession, requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { invites, users } from "@/lib/db/schema";
import { countAdmins } from "@/lib/users";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,31}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX_NAME_LENGTH = 80;
const MAX_PASSWORD_LENGTH = 1024;
const MIN_PASSWORD_LENGTH = 8;
const INVITE_DAYS = 7;

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function roleField(value: string): "admin" | "user" | null {
  return value === "admin" || value === "user" ? value : null;
}

export async function createUser(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin();

  const username = field(formData, "username").toLowerCase();
  const email = field(formData, "email").toLowerCase();
  const displayName = field(formData, "displayName").slice(0, MAX_NAME_LENGTH);
  const password = typeof formData.get("password") === "string"
    ? String(formData.get("password"))
    : "";
  const role = roleField(field(formData, "role")) ?? "user";

  if (!USERNAME_PATTERN.test(username)) {
    return {
      status: "error",
      message:
        "Username must be 3ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“32 characters: lowercase letters, numbers, underscores or hyphens.",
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

  try {
    await getDb().insert(users).values({
      username,
      email,
      displayName: displayName || username,
      role,
      passwordHash: await hashPassword(password),
    });
  } catch (error) {
    const message = String(
      error instanceof Error ? error.message : "Could not create the account.",
    );
    if (message.includes("users_username_unique")) {
      return { status: "error", message: "That username is already taken." };
    }
    if (message.includes("users_email_unique")) {
      return { status: "error", message: "That email is already in use." };
    }
    console.error("Could not create user", error);
    return { status: "error", message: "Could not create the account." };
  }

  revalidatePath("/admin");
  return { status: "saved", message: `Created ${username}.` };
}

export async function createInvite(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin();
  const email = field(formData, "email").toLowerCase();
  const role = roleField(field(formData, "role")) ?? "user";

  if (email && !EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const token = randomBytes(24).toString("base64url");
  await getDb().insert(invites).values({
    token,
    email: email || null,
    role,
    createdBy: admin.id,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
  });

  revalidatePath("/admin");
  return {
    status: "saved",
    message: "Invite created. It expires in 7 days.",
    inviteLink: `/invite/${token}`,
  };
}

export async function revokeInvite(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = field(formData, "inviteId");
  if (!UUID_PATTERN.test(id)) return;

  await getDb().delete(invites).where(eq(invites.id, id));
  revalidatePath("/admin");
}

export async function updateUserRole(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = field(formData, "userId");
  const role = roleField(field(formData, "role"));
  if (!UUID_PATTERN.test(userId) || !role) return;

  const target = await getDb().query.users.findFirst({
    where: eq(users.id, userId),
  });
  if (!target) return;

  if (
    target.role === "admin" &&
    role === "user" &&
    (await countAdmins()) <= 1
  ) {
    return;
  }

  await getDb()
    .update(users)
    .set({ role, updatedAt: new Date() })
    .where(eq(users.id, userId));

  if (target.id === admin.id) {
    revalidatePath("/");
  }
  revalidatePath("/admin");
}

export async function deleteUser(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = field(formData, "userId");
  if (!UUID_PATTERN.test(userId) || userId === admin.id) return;

  const target = await getDb().query.users.findFirst({
    where: eq(users.id, userId),
  });
  if (!target) return;

  if (target.role === "admin" && (await countAdmins()) <= 1) return;

  await getDb().delete(users).where(eq(users.id, userId));
  revalidatePath("/admin");
}


export async function acceptInvite(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const token = field(formData, "token");
  const username = field(formData, "username").toLowerCase();
  const displayName = field(formData, "displayName").slice(0, MAX_NAME_LENGTH);
  const password = typeof formData.get("password") === "string"
    ? String(formData.get("password"))
    : "";
  const submittedEmail = field(formData, "email").toLowerCase();

  if (!USERNAME_PATTERN.test(username)) {
    return {
      status: "error",
      message:
        "Username must be 3â€“32 characters: lowercase letters, numbers, underscores or hyphens.",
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

  const db = getDb();
  let createdUserId: string | null = null;
  let createdUsername: string | null = null;

  try {
    await db.transaction(async (tx) => {
      const [invite] = await tx
        .select()
        .from(invites)
        .where(
          and(
            eq(invites.token, token),
            isNull(invites.usedAt),
            gt(invites.expiresAt, new Date()),
          ),
        )
        .limit(1);

      if (!invite) throw new Error("invalid-invite");

      const email = invite.email ?? submittedEmail;
      if (!EMAIL_PATTERN.test(email)) {
        throw new Error("invalid-email");
      }

      const [created] = await tx
        .insert(users)
        .values({
          username,
          email,
          displayName: displayName || username,
          role: invite.role,
          passwordHash: await hashPassword(password),
        })
        .returning({ id: users.id, username: users.username });

      if (!created) throw new Error("create-failed");

      await tx
        .update(invites)
        .set({ usedAt: new Date(), usedBy: created.id })
        .where(eq(invites.id, invite.id));

      createdUserId = created.id;
      createdUsername = created.username;
    });
  } catch (error) {
    const message = String(
      error instanceof Error ? error.message : "Could not accept invite.",
    );
    if (message === "invalid-invite") {
      return {
        status: "error",
        message: "This invite is invalid or has expired.",
      };
    }
    if (message === "invalid-email") {
      return { status: "error", message: "Enter a valid email address." };
    }
    if (message.includes("users_username_unique")) {
      return { status: "error", message: "That username is already taken." };
    }
    if (message.includes("users_email_unique")) {
      return { status: "error", message: "That email is already in use." };
    }
    console.error("Could not accept invite", error);
    return { status: "error", message: "Could not create the account." };
  }

  if (!createdUserId || !createdUsername) {
    return { status: "error", message: "Could not create the account." };
  }

  const session = await getSession();
  session.userId = createdUserId;
  session.username = createdUsername;
  await session.save();

  redirect("/");
}