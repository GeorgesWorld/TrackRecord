import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string {
  const value = process.env.SESSION_SECRET?.trim();
  if (!value) {
    throw new Error("SESSION_SECRET is not set");
  }
  return value;
}

/** Stable signed token used by one-click unsubscribe links. */
export function createUnsubscribeToken(userId: string): string {
  return createHmac("sha256", secret())
    .update(`unsubscribe:${userId}`)
    .digest("base64url");
}

export function verifyUnsubscribeToken(
  userId: string,
  token: string,
): boolean {
  const expected = createUnsubscribeToken(userId);
  const left = Buffer.from(expected);
  const right = Buffer.from(token);
  return left.length === right.length && timingSafeEqual(left, right);
}
