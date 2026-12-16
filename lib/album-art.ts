import "server-only";

import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { albumArt, albums } from "@/lib/db/schema";

export const MAX_ART_BYTES = 5 * 1024 * 1024;

export type ArtworkData = {
  contentType: string;
  data: Buffer;
};

export type ArtworkResult =
  | { ok: true; artwork: ArtworkData }
  | { ok: false; message: string };

function sniffImageType(data: Buffer): string | null {
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return "image/png";
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    data.length >= 12 &&
    data.toString("ascii", 0, 4) === "RIFF" &&
    data.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function readArtworkFile(file: File): Promise<ArtworkResult> {
  if (file.size === 0) {
    return { ok: false, message: "Choose an image file." };
  }
  if (file.size > MAX_ART_BYTES) {
    return { ok: false, message: "Album art must be 5 MB or smaller." };
  }

  const data = Buffer.from(await file.arrayBuffer());
  const contentType = sniffImageType(data);
  if (!contentType) {
    return {
      ok: false,
      message: "Album art must be a PNG, JPEG or WebP image.",
    };
  }

  return { ok: true, artwork: { contentType, data } };
}

export function artworkUrl(albumId: string, version = Date.now()): string {
  return `/api/album-art/${albumId}?v=${version}`;
}

export async function storeAlbumArt(
  albumId: string,
  artwork: ArtworkData,
): Promise<string> {
  const db = getDb();
  const now = new Date();
  const coverUrl = artworkUrl(albumId);

  await db.transaction(async (tx) => {
    await tx
      .insert(albumArt)
      .values({
        albumId,
        contentType: artwork.contentType,
        data: artwork.data,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: albumArt.albumId,
        set: {
          contentType: artwork.contentType,
          data: artwork.data,
          updatedAt: now,
        },
      });

    await tx
      .update(albums)
      .set({ coverUrl })
      .where(eq(albums.id, albumId));
  });

  return coverUrl;
}

export async function removeAlbumArt(albumId: string): Promise<void> {
  await getDb().delete(albumArt).where(eq(albumArt.albumId, albumId));
}
