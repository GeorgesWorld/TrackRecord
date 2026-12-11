import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import { after } from "next/server";

import { getDb } from "@/lib/db/client";
import { albums, entries } from "@/lib/db/schema";
import { syncAlbumToSubsonic } from "@/lib/integrations/subsonic";
import { getSettings, type Settings } from "@/lib/settings";
import { isAdminUser } from "@/lib/users";

export type SubsonicLibrarySummary = {
  albumsSynced: number;
  ratingsSynced: number;
  tracksStarred: number;
  tracksSkipped: number;
  tracksFailed: number;
  albumsNotFound: number;
  albumsFailed: number;
};

type SyncTarget = {
  title: string;
  artist: string;
  rating: string | null;
  favouriteTracks: { title: string }[];
};

function favouriteTracks(value: unknown): { title: string }[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (track): track is { title: string } =>
      typeof track === "object" &&
      track !== null &&
      "title" in track &&
      typeof (track as { title: unknown }).title === "string",
  );
}

async function syncTargets(
  settings: Settings,
  targets: SyncTarget[],
): Promise<SubsonicLibrarySummary> {
  const syncRatings =
    settings.subsonicSyncMode === "ratings" ||
    settings.subsonicSyncMode === "ratings-favourites";
  const syncFavourites = settings.subsonicSyncMode === "ratings-favourites";

  const summary: SubsonicLibrarySummary = {
    albumsSynced: 0,
    ratingsSynced: 0,
    tracksStarred: 0,
    tracksSkipped: 0,
    tracksFailed: 0,
    albumsNotFound: 0,
    albumsFailed: 0,
  };

  for (const target of targets) {
    if (!target.rating && target.favouriteTracks.length === 0) continue;

    const result = await syncAlbumToSubsonic(settings, {
      ...target,
      syncRatings,
      syncFavourites,
    });

    switch (result.status) {
      case "synced":
        summary.albumsSynced += 1;
        if (result.ratingSynced) summary.ratingsSynced += 1;
        summary.tracksStarred += result.tracksStarred;
        summary.tracksSkipped += result.tracksSkipped;
        summary.tracksFailed += result.tracksFailed;
        break;
      case "not-found":
        summary.albumsNotFound += 1;
        break;
      case "error":
        summary.albumsFailed += 1;
        console.error("Subsonic album sync failed", target.title, result.message);
        break;
      case "not-configured":
        return summary;
    }
  }

  return summary;
}

async function libraryTargets(userId: string): Promise<SyncTarget[]> {
  const rows = await getDb()
    .select({
      title: albums.title,
      artist: albums.artist,
      rating: entries.rating,
      favouriteTracks: entries.favouriteTracks,
    })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(eq(entries.userId, userId));

  return rows.map((row) => ({
    title: row.title,
    artist: row.artist,
    rating: row.rating,
    favouriteTracks: favouriteTracks(row.favouriteTracks),
  }));
}

/** Syncs the whole library for the manual Settings action. */
export async function syncSubsonicLibrary(
  userId: string,
): Promise<SubsonicLibrarySummary> {
  if (!(await isAdminUser(userId))) {
    return {
      albumsSynced: 0,
      ratingsSynced: 0,
      tracksStarred: 0,
      tracksSkipped: 0,
      tracksFailed: 0,
      albumsNotFound: 0,
      albumsFailed: 0,
    };
  }

  const settings = await getSettings(userId);
  return syncTargets(settings, await libraryTargets(userId));
}

async function syncAlbumIds(
  userId: string,
  albumIds: string[],
): Promise<void> {
  if (albumIds.length === 0) return;

  const settings = await getSettings(userId);
  if (
    settings.subsonicSyncMode === "off" ||
    !settings.subsonicUrl ||
    !settings.subsonicUsername ||
    !settings.subsonicPassword
  ) {
    return;
  }

  const rows = await getDb()
    .select({
      title: albums.title,
      artist: albums.artist,
      rating: entries.rating,
      favouriteTracks: entries.favouriteTracks,
    })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(
      and(
        eq(entries.userId, userId),
        inArray(entries.albumId, albumIds),
      ),
    );

  const targets = rows.map((row) => ({
    title: row.title,
    artist: row.artist,
    rating: row.rating,
    favouriteTracks: favouriteTracks(row.favouriteTracks),
  }));

  await syncTargets(settings, targets);
}

/**
 * Runs after the response so saving or importing entries never waits on the
 * music server. Called for every saved entry; the mode decides what is pushed.
 */
export function scheduleSubsonicAlbumSync(
  userId: string,
  albumIds: string[],
): void {
  if (albumIds.length === 0) return;

  after(async () => {
    try {
      if (!(await isAdminUser(userId))) return;
      await syncAlbumIds(userId, albumIds);
    } catch (error) {
      console.error("Subsonic sync failed", error);
    }
  });
}
