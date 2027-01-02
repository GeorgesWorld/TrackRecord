import type { SessionOptions } from "iron-session";

import { readTrimmedSecret } from "@/lib/secrets";

export const sessionCookieName = "trackrecord_session";

export type SessionData = {
  userId?: string;
  username?: string;
};

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const MIN_SECRET_LENGTH = 32;

function isSecureCookie(): boolean {
  const override = process.env.SESSION_COOKIE_SECURE?.trim().toLowerCase();
  if (override === "true") return true;
  if (override === "false") return false;
  return process.env.NODE_ENV === "production";
}

/**
 * Built lazily so a missing secret does not break `next build`, while any
 * runtime request that needs a session fails loudly with a useful message.
 */
export function getSessionOptions(): SessionOptions {
  const password = readTrimmedSecret("SESSION_SECRET");

  if (!password || password.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `SESSION_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`,
    );
  }

  return {
    cookieName: sessionCookieName,
    password,
    ttl: SESSION_TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      secure: isSecureCookie(),
      sameSite: "lax",
      path: "/",
    },
  };
}
