import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { albums, entries } from "@/lib/db/schema";
import {
  syncAlbumToSubsonic,
  syncListenLaterPlaylist,
} from "@/lib/integrations/subsonic";
import { enqueueJob } from "@/lib/jobs/queue";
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

function emptySummary(): SubsonicLibrarySummary {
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

/** Syncs the whole library for the manual Settings action. */
export async function syncSubsonicLibrary(
  userId: string,
): Promise<SubsonicLibrarySummary> {
  if (!(await isAdminUser(userId))) return emptySummary();

  const settings = await getSettings(userId);
  return syncTargets(settings, await libraryTargets(userId));
}

/** Worker handler: pushes one album's rating and favourite tracks. */
export async function syncSubsonicAlbumForUser(
  userId: string,
  albumId: string,
): Promise<void> {
  if (!(await isAdminUser(userId))) return;

  const summary = await syncSubsonicAlbums(userId, [albumId]);
  if (summary.albumsFailed > 0) {
    throw new Error(
      `Subsonic sync failed for ${summary.albumsFailed} album(s).`,
    );
  }
}

async function syncSubsonicAlbums(
  userId: string,
  albumIds: string[],
): Promise<SubsonicLibrarySummary> {
  if (albumIds.length === 0) return emptySummary();

  const settings = await getSettings(userId);
  if (
    settings.subsonicSyncMode === "off" ||
    !settings.subsonicUrl ||
    !settings.subsonicUsername ||
    !settings.subsonicPassword
  ) {
    return emptySummary();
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

  return syncTargets(settings, targets);
}

/**
 * Queues a music-server sync for saved entries. The worker performs the HTTP
 * work, so saving or importing entries never waits on the music server.
 */
export async function scheduleSubsonicAlbumSync(
  userId: string,
  albumIds: string[],
): Promise<void> {
  const ids = [...new Set(albumIds)].filter(Boolean);
  if (ids.length === 0) return;
  if (!(await isAdminUser(userId))) return;

  try {
    await Promise.all(
      ids.map((albumId) =>
        enqueueJob(
          "subsonic.sync-album",
          { userId, albumId },
          { dedupeKey: `subsonic:${userId}:${albumId}` },
        ),
      ),
    );
  } catch (error) {
    console.error("Could not queue Subsonic sync", error);
  }
}

const playlistConfigured = (settings: Settings): boolean =>
  settings.subsonicListenLaterPlaylist &&
  Boolean(
    settings.subsonicUrl &&
      settings.subsonicUsername &&
      settings.subsonicPassword,
  );

/** Queues a rebuild of the Listen Later playlist after a want-list change. */
export async function scheduleSubsonicPlaylistSync(
  userId: string,
): Promise<void> {
  if (!(await isAdminUser(userId))) return;

  const settings = await getSettings(userId);
  if (!playlistConfigured(settings)) return;

  try {
    await enqueueJob(
      "subsonic.sync-playlist",
      { userId },
      { dedupeKey: `subsonic-playlist:${userId}` },
    );
  } catch (error) {
    console.error("Could not queue Subsonic playlist sync", error);
  }
}

/** Worker handler: rebuilds the playlist from the current Listen Later list. */
export async function syncSubsonicPlaylistForUser(
  userId: string,
): Promise<void> {
  if (!(await isAdminUser(userId))) return;

  const settings = await getSettings(userId);
  if (!playlistConfigured(settings)) return;

  const rows = await getDb()
    .select({ title: albums.title, artist: albums.artist })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(
      and(eq(entries.userId, userId), eq(entries.status, "want")),
    )
    .orderBy(asc(entries.createdAt));

  const result = await syncListenLaterPlaylist(settings, rows);
  if (result.status === "error") {
    throw new Error(result.message);
  }
}
