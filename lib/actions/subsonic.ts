"use server";

import { revalidatePath } from "next/cache";

import type { SubsonicLibrarySummary } from "@/lib/integrations/subsonic-sync";
import {
  scheduleSubsonicPlaylistSync,
  syncSubsonicLibrary as runLibrarySync,
} from "@/lib/integrations/subsonic-sync";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { appSettings } from "@/lib/db/schema";
import {
  getSettings,
  isSubsonicSyncMode,
  type SubsonicSyncMode,
} from "@/lib/settings";

export type SubsonicSyncResult = {
  status: "idle" | "done" | "error";
  message: string;
} & Partial<SubsonicLibrarySummary>;

function summaryMessage(summary: SubsonicLibrarySummary): string {
  if (
    summary.albumsSynced === 0 &&
    summary.albumsNotFound === 0 &&
    summary.albumsFailed === 0
  ) {
    return "Nothing to sync yet.";
  }

  const parts = [
    `${summary.albumsSynced} album${summary.albumsSynced === 1 ? "" : "s"} synced`,
  ];

  if (summary.ratingsSynced > 0) {
    parts.push(
      `${summary.ratingsSynced} rating${summary.ratingsSynced === 1 ? "" : "s"}`,
    );
  }
  if (summary.tracksStarred > 0) {
    parts.push(
      `${summary.tracksStarred} favourite track${summary.tracksStarred === 1 ? "" : "s"} starred`,
    );
  }

  const extras: string[] = [];
  if (summary.tracksSkipped > 0) {
    extras.push(
      `${summary.tracksSkipped} track${summary.tracksSkipped === 1 ? "" : "s"} not matched`,
    );
  }
  if (summary.tracksFailed > 0) {
    extras.push(
      `${summary.tracksFailed} track${summary.tracksFailed === 1 ? "" : "s"} failed`,
    );
  }
  if (summary.albumsNotFound > 0) {
    extras.push(
      `${summary.albumsNotFound} album${summary.albumsNotFound === 1 ? "" : "s"} not found`,
    );
  }
  if (summary.albumsFailed > 0) {
    extras.push(
      `${summary.albumsFailed} album${summary.albumsFailed === 1 ? "" : "s"} failed`,
    );
  }

  return `${parts.join(", ")}.${extras.length > 0 ? ` ${extras.join(", ")}.` : ""}`;
}

/**
 * Saves the chosen sync mode and runs a full library sync. Used by the manual
 * button under the Subsonic settings, so changing the mode and pressing the
 * button does not require a separate save.
 */
export async function syncSubsonicLibrary(
  mode: SubsonicSyncMode,
): Promise<SubsonicSyncResult> {
  if (!isSubsonicSyncMode(mode)) {
    return { status: "error", message: "Choose a valid sync mode." };
  }

  const user = await requireUser();
  if (user.role !== "admin") {
    return {
      status: "error",
      message: "Subsonic / Navidrome is available to admin accounts only.",
    };
  }

  const updatedAt = new Date();

  await getDb()
    .insert(appSettings)
    .values({ userId: user.id, subsonicSyncMode: mode, updatedAt })
    .onConflictDoUpdate({
      target: appSettings.userId,
      set: { subsonicSyncMode: mode, updatedAt },
    });

  revalidatePath("/settings");

  if (mode === "off") {
    return { status: "error", message: "Choose a sync mode first." };
  }

  const settings = await getSettings(user.id);
  if (
    !settings.subsonicUrl ||
    !settings.subsonicUsername ||
    !settings.subsonicPassword
  ) {
    return {
      status: "error",
      message: "Add and save your music server credentials first.",
    };
  }

  try {
    const summary = await runLibrarySync(user.id);
    await scheduleSubsonicPlaylistSync(user.id);
    const failed = summary.albumsFailed + summary.tracksFailed;

    return {
      status: failed > 0 ? "error" : "done",
      message: summaryMessage(summary),
      ...summary,
    };
  } catch (error) {
    console.error("Music server sync failed", error);
    return {
      status: "error",
      message: "Could not sync with your music server.",
    };
  }
}
