"use server";

import { redirect } from "next/navigation";

import type { LoginActionState } from "@/lib/actions/types";
import {
  clearLoginFailures,
  getLoginThrottleKey,
  isLoginBlocked,
  recordLoginFailure,
} from "@/lib/auth/login-throttle";
import { safeNextPath } from "@/lib/auth/next-path";
import { isPasswordHash, verifyPassword } from "@/lib/auth/password";
import { getSession } from "@/lib/auth/session";
import {
  AuthConfigError,
  ensureBootstrapAdmin,
  findUserByLogin,
} from "@/lib/users";

const MAX_PASSWORD_LENGTH = 1024;
const INVALID_MESSAGE = "Incorrect username or password. Try again.";

export async function login(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const loginValue = formData.get("username");
  const password = formData.get("password");

  if (typeof loginValue !== "string" || loginValue.trim().length === 0) {
    return { status: "error", message: "Enter your username or email." };
  }

  if (typeof password !== "string" || password.length === 0) {
    return { status: "error", message: "Enter your password to sign in." };
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return { status: "error", message: INVALID_MESSAGE };
  }

  const throttleKey = await getLoginThrottleKey();
  if (await isLoginBlocked(throttleKey)) {
    return {
      status: "error",
      message: "Too many sign-in attempts. Try again in 15 minutes.",
    };
  }

  try {
    await ensureBootstrapAdmin();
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

  const user = await findUserByLogin(loginValue);
  if (!user || !isPasswordHash(user.passwordHash)) {
    await recordLoginFailure(throttleKey);
    return { status: "error", message: INVALID_MESSAGE };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await recordLoginFailure(throttleKey);
    return { status: "error", message: INVALID_MESSAGE };
  }

  await clearLoginFailures(throttleKey);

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
