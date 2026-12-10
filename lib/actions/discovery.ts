"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { dismissedSuggestions } from "@/lib/db/schema";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Hides a suggested release group from both discovery lists. Hidden items can
 * be brought back from Settings.
 */
export async function dismissSuggestion(mbid: string): Promise<void> {
  if (!UUID_PATTERN.test(mbid)) return;

  const user = await requireUser();

  await getDb()
    .insert(dismissedSuggestions)
    .values({ userId: user.id, mbid })
    .onConflictDoUpdate({
      target: [dismissedSuggestions.userId, dismissedSuggestions.mbid],
      set: { dismissedAt: new Date() },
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
