import "server-only";

import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  getSessionOptions,
  type SessionData,
} from "@/lib/auth/session-config";
import type { User } from "@/lib/db/schema";
import { findUserById } from "@/lib/users";

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), getSessionOptions());
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session.userId) return null;
  return findUserById(session.userId);
}

/**
 * Resolves the signed-in user for pages and Server Functions. Proxy protects
 * the routes too, but each mutation checks again because matchers can drift.
 */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    // A session can outlive its user after a restore or a fresh database.
    const session = await getSession();
    session.destroy();
    redirect("/login");
  }
  return user;
}

/** Admin pages and mutations check the role, not just a session. */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}
