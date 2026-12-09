"use server";

import { redirect } from "next/navigation";

import type { LoginActionState } from "@/lib/actions/types";
import { safeNextPath } from "@/lib/auth/next-path";
import { isPasswordHash, verifyPassword } from "@/lib/auth/password";
import { getSession } from "@/lib/auth/session";
import type { User } from "@/lib/db/schema";
import { AuthConfigError, ensureSeedUser } from "@/lib/users";

const MAX_PASSWORD_LENGTH = 1024;

export async function login(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const password = formData.get("password");

  if (typeof password !== "string" || password.length === 0) {
    return { status: "error", message: "Enter your password to sign in." };
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return { status: "error", message: "Incorrect password. Try again." };
  }

  let user: User;
  try {
    user = await ensureSeedUser();
  } catch (error) {
    if (error instanceof AuthConfigError) {
      console.error("Authentication is not configured", error.message);
      return {
        status: "error",
        message:
          "Sign-in is not configured. Generate a password hash with `npm run auth:hash` and set APP_PASSWORD_HASH.",
      };
    }
    console.error("Could not prepare the configured user", error);
    return {
      status: "error",
      message: "Could not sign in right now. Check the server logs.",
    };
  }

  if (!isPasswordHash(user.passwordHash)) {
    return {
      status: "error",
      message:
        "Sign-in is not configured. Generate a password hash with `npm run auth:hash` and set APP_PASSWORD_HASH.",
    };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return { status: "error", message: "Incorrect password. Try again." };
  }

  const session = await getSession();
  session.userId = user.id;
  session.username = user.username;
  await session.save();

  redirect(safeNextPath(formData.get("next")));
}

export async function logout(): Promise<void> {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
