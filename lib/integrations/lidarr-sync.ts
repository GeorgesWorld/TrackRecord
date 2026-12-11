import "server-only";

import { inArray } from "drizzle-orm";
import { after } from "next/server";

import { getDb } from "@/lib/db/client";
import { albums } from "@/lib/db/schema";
import {
  LidarrError,
  requestAlbumInLidarr,
  type LidarrArtistCache,
} from "@/lib/integrations/lidarr";
import { getSettings } from "@/lib/settings";
import { isAdminUser } from "@/lib/users";

/**
 * Requests newly tracked albums in Lidarr after the response has been sent, so
 * saving an entry never waits on the integration. Missing credentials and
 * Lidarr failures are logged and otherwise ignored.
 */
export function scheduleLidarrSync(
  userId: string,
  albumIds: string[],
): void {
  const ids = [...new Set(albumIds)].filter(Boolean);
  if (ids.length === 0) return;

  after(async () => {
    try {
      if (!(await isAdminUser(userId))) return;

      const settings = await getSettings(userId);
      if (!settings.lidarrUrl || !settings.lidarrApiKey) return;

      const rows = await getDb()
        .select({
          mbid: albums.mbid,
          title: albums.title,
          artist: albums.artist,
          artistMbid: albums.artistMbid,
        })
        .from(albums)
        .where(inArray(albums.id, ids));

      const cache: LidarrArtistCache = new Map();

      for (const album of rows) {
        if (!album.artistMbid) continue;

        try {
          await requestAlbumInLidarr(settings, album, cache);
        } catch (error) {
          if (error instanceof LidarrError) {
            console.error(
              "Automatic Lidarr sync failed",
              album.artist,
              album.title,
              error.message,
            );
          } else {
            console.error("Automatic Lidarr sync failed", album, error);
          }
        }
      }
    } catch (error) {
      console.error("Automatic Lidarr sync failed", error);
    }
  });
}
