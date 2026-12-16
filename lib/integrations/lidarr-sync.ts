import "server-only";

import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { albums } from "@/lib/db/schema";
import { requestAlbumInLidarr } from "@/lib/integrations/lidarr";
import { recordIntegrationStatus } from "@/lib/integrations/status";
import { enqueueJob } from "@/lib/jobs/queue";
import { getSettings } from "@/lib/settings";
import { isAdminUser } from "@/lib/users";

/**
 * Queues Lidarr requests for newly tracked albums. The worker performs the
 * HTTP work, so saving or importing an entry never waits on Lidarr.
 */
export async function scheduleLidarrSync(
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
          "lidarr.request-album",
          { userId, albumId },
          { dedupeKey: `lidarr:${userId}:${albumId}` },
        ),
      ),
    );
  } catch (error) {
    console.error("Could not queue Lidarr sync", error);
  }
}

/** Worker handler: requests one album in Lidarr, or no-ops when unconfigured. */
export async function requestAlbumInLidarrForUser(
  userId: string,
  albumId: string,
): Promise<void> {
  if (!(await isAdminUser(userId))) return;

  const settings = await getSettings(userId);
  if (!settings.lidarrUrl || !settings.lidarrApiKey) return;

  const album = await getDb().query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album?.artistMbid || !album.mbid) return;

  try {
    await requestAlbumInLidarr(settings, {
      mbid: album.mbid,
      title: album.title,
      artist: album.artist,
      artistMbid: album.artistMbid,
    });
    await recordIntegrationStatus(userId, albumId, "lidarr", "ok");
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lidarr request failed.";
    await recordIntegrationStatus(
      userId,
      albumId,
      "lidarr",
      "error",
      message,
    ).catch(() => undefined);
    throw error;
  }
}
