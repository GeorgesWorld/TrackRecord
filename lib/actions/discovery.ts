"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { dismissedSuggestions } from "@/lib/db/schema";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Matches the "Hide for 30 days" option in the discovery list. */
const HIDE_DAYS = 30;

export type SuggestionHideMode = "month" | "forever";

/**
 * Hides a suggested release group from both discovery lists. A monthly hide
 * expires on its own; a permanent hide can be undone from Settings.
 */
export async function dismissSuggestion(
  mbid: string,
  hideFor: SuggestionHideMode,
): Promise<void> {
  if (!UUID_PATTERN.test(mbid)) return;
  if (hideFor !== "month" && hideFor !== "forever") return;

  const user = await requireUser();
  const dismissedUntil =
    hideFor === "month"
      ? new Date(Date.now() + HIDE_DAYS * 24 * 60 * 60 * 1000)
      : null;

  await getDb()
    .insert(dismissedSuggestions)
    .values({ userId: user.id, mbid, dismissedUntil })
    .onConflictDoUpdate({
      target: [dismissedSuggestions.userId, dismissedSuggestions.mbid],
      set: { dismissedAt: new Date(), dismissedUntil },
    });

  revalidatePath("/search");
  revalidatePath("/settings");
}

/** Brings every hidden suggestion back. */
export async function restoreHiddenSuggestions(): Promise<void> {
  const user = await requireUser();

  await getDb()
    .delete(dismissedSuggestions)
    .where(eq(dismissedSuggestions.userId, user.id));

  revalidatePath("/search");
  revalidatePath("/settings");
}
