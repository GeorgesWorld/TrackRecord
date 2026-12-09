"use server";

import { eq } from "drizzle-orm";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { albums } from "@/lib/db/schema";
import {
  LidarrError,
  requestAlbumInLidarr,
} from "@/lib/integrations/lidarr";
import { getSettings } from "@/lib/settings";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LidarrActionState = {
  status: "idle" | "requested" | "already-requested" | "error";
  message?: string;
};

export async function requestLidarrAlbum(
  albumId: string,
): Promise<LidarrActionState> {
  const user = await requireUser();

  if (!UUID_PATTERN.test(albumId)) {
    return { status: "error", message: "Album not found." };
  }

  const album = await getDb().query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album) return { status: "error", message: "Album not found." };

  const settings = await getSettings(user.id);
  if (!settings.lidarrUrl || !settings.lidarrApiKey) {
    return {
      status: "error",
      message: "Add the Lidarr server address and API key in Settings first.",
    };
  }

  try {
    const result = await requestAlbumInLidarr(settings, {
      mbid: album.mbid,
      title: album.title,
      artist: album.artist,
      artistMbid: album.artistMbid,
    });

    return { status: result.status, message: result.message };
  } catch (error) {
    if (error instanceof LidarrError) {
      return { status: "error", message: error.message };
    }

    console.error("Lidarr request failed", error);
    return {
      status: "error",
      message: "Could not request this album in Lidarr.",
    };
  }
}
