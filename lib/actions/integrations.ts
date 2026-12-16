"use server";

import { and, asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  albums,
  collectionItems,
  entries,
} from "@/lib/db/schema";
import {
  LidarrError,
  requestAlbumInLidarr,
  type LidarrArtistCache,
} from "@/lib/integrations/lidarr";
import {
  recordIntegrationStatus,
  scheduleIntegrationStatusCheck,
} from "@/lib/integrations/status";
import { getSettings } from "@/lib/settings";

const lidarrBulkScopes = [
  "all",
  "rated",
  "listened",
  "loved",
  "island",
  "want",
  "owned",
  "wanted",
] as const;

export type LidarrBulkScope = (typeof lidarrBulkScopes)[number];

export type LidarrBulkResult = {
  status: "idle" | "done" | "error";
  message: string;
  requested?: number;
  existing?: number;
  failed?: number;
  skipped?: number;
};

/** Queues a read-only completeness check for the admin's integrations. */
export async function refreshIntegrationStatus(): Promise<void> {
  const user = await requireUser();
  if (user.role !== "admin") return;
  await scheduleIntegrationStatusCheck(user.id);
  revalidatePath("/settings");
}

/**
 * Checks every album in the chosen library filter once and requests the ones
 * Lidarr is missing. Artists are cached for the run so each is resolved once.
 */
export async function lookForAlbumsInLidarr(
  scope: string,
): Promise<LidarrBulkResult> {
  const user = await requireUser();
  if (user.role !== "admin") {
    return {
      status: "error",
      message: "Lidarr is available to admin accounts only.",
    };
  }

  if (!(lidarrBulkScopes as readonly string[]).includes(scope)) {
    return { status: "error", message: "Choose a valid album filter." };
  }

  const settings = await getSettings(user.id);
  if (!settings.lidarrUrl || !settings.lidarrApiKey) {
    return {
      status: "error",
      message:
        "Test and save the Lidarr address and API key in Settings first.",
    };
  }

  const conditions = [eq(entries.userId, user.id)];

  switch (scope as LidarrBulkScope) {
    case "rated":
      conditions.push(sql`${entries.rating} is not null`);
      break;
    case "listened":
      conditions.push(eq(entries.status, "listened"));
      break;
    case "loved":
      conditions.push(sql`${entries.rating} >= 6.0`);
      break;
    case "island":
      conditions.push(eq(entries.rating, "7.0"));
      break;
    case "want":
      conditions.push(eq(entries.status, "want"));
      break;
    case "owned":
      conditions.push(eq(collectionItems.status, "owned"));
      break;
    case "wanted":
      conditions.push(eq(collectionItems.status, "wanted"));
      break;
    case "all":
      break;
  }

  const rows = await getDb()
    .select({
      albumId: albums.id,
      mbid: albums.mbid,
      title: albums.title,
      artist: albums.artist,
      artistMbid: albums.artistMbid,
    })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .leftJoin(
      collectionItems,
      and(
        eq(collectionItems.userId, entries.userId),
        eq(collectionItems.albumId, entries.albumId),
      ),
    )
    .where(and(...conditions))
    .orderBy(asc(albums.artist), asc(albums.title));

  if (rows.length === 0) {
    return {
      status: "done",
      message: "No albums match that filter.",
      requested: 0,
      existing: 0,
      failed: 0,
      skipped: 0,
    };
  }

  const cache: LidarrArtistCache = new Map();
  const failures: string[] = [];
  let requested = 0;
  let existing = 0;
  let skipped = 0;

  for (const album of rows) {
    const mbid = album.mbid;
    const artistMbid = album.artistMbid;
    if (!artistMbid || !mbid) {
      skipped += 1;
      continue;
    }

    try {
      const result = await requestAlbumInLidarr(
        settings,
        {
          mbid,
          title: album.title,
          artist: album.artist,
          artistMbid,
        },
        cache,
      );
      if (result.status === "requested") requested += 1;
      else existing += 1;
      await recordIntegrationStatus(
        user.id,
        album.albumId,
        "lidarr",
        "ok",
      ).catch(() => undefined);
    } catch (error) {
      if (!(error instanceof LidarrError)) {
        console.error("Bulk Lidarr request failed", album.artist, error);
      }
      const message = `${
        error instanceof LidarrError
          ? error.message
          : "could not be requested."
      }`;
      await recordIntegrationStatus(
        user.id,
        album.albumId,
        "lidarr",
        "error",
        message,
      ).catch(() => undefined);
      failures.push(`${album.artist} — ${album.title}: ${message}`);
    }
  }

  const failed = failures.length;
  const parts = [
    `Checked ${rows.length} album${rows.length === 1 ? "" : "s"}`,
    `requested ${requested}`,
    `${existing} already in Lidarr`,
  ];

  if (skipped > 0) {
    parts.push(`${skipped} skipped without an artist ID`);
  }
  if (failed > 0) {
    parts.push(`${failed} failed`);
  }

  return {
    status: "done",
    message: `${parts.join(", ")}.${
      failures.length > 0 ? ` ${failures.slice(0, 3).join(" ")}` : ""
    }`,
    requested,
    existing,
    failed,
    skipped,
  };
}
