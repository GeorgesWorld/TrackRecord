"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  readArtworkFile,
  artworkUrl,
  type ArtworkData,
} from "@/lib/album-art";
import type { CustomAlbumActionState } from "@/lib/actions/types";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { albumArt, albums, entries } from "@/lib/db/schema";
import { scheduleSubsonicPlaylistSync } from "@/lib/integrations/subsonic-sync";

const PRIMARY_TYPES = ["Album", "EP", "Single", "Compilation", "Live", "Other"];

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function createCustomAlbum(
  _previousState: CustomAlbumActionState,
  formData: FormData,
): Promise<CustomAlbumActionState> {
  const user = await requireUser();
  const title = field(formData, "title").slice(0, 300);
  const artist = field(formData, "artist").slice(0, 300);
  const rawYear = field(formData, "year");
  const primaryType = field(formData, "primaryType");

  if (!title || !artist) {
    return {
      status: "error",
      message: "Enter both an album title and an artist.",
    };
  }

  let year: number | null = null;
  if (rawYear) {
    const parsedYear = Number(rawYear);
    if (
      !Number.isInteger(parsedYear) ||
      parsedYear < 1000 ||
      parsedYear > 2100
    ) {
      return { status: "error", message: "Year must be a four-digit number." };
    }
    year = parsedYear;
  }

  const type = PRIMARY_TYPES.includes(primaryType) ? primaryType : "Album";

  let artwork: ArtworkData | null = null;
  const file = formData.get("artwork");
  if (typeof file === "object" && file !== null && "size" in file) {
    const candidate = file as File;
    if (candidate.size > 0) {
      const parsed = await readArtworkFile(candidate);
      if (!parsed.ok) {
        return { status: "error", message: parsed.message };
      }
      artwork = parsed.artwork;
    }
  }

  let albumId: string;
  try {
    albumId = await getDb().transaction(async (tx) => {
      const [album] = await tx
        .insert(albums)
        .values({
          mbid: null,
          title,
          artist,
          year,
          primaryType: type,
          genres: [],
          coverUrl: null,
          fetchedAt: new Date(),
        })
        .returning({ id: albums.id });

      if (!album) throw new Error("create-failed");

      if (artwork) {
        await tx.insert(albumArt).values({
          albumId: album.id,
          contentType: artwork.contentType,
          data: artwork.data,
        });
        await tx
          .update(albums)
          .set({ coverUrl: artworkUrl(album.id) })
          .where(eq(albums.id, album.id));
      }

      await tx.insert(entries).values({
        userId: user.id,
        albumId: album.id,
        status: "want",
        rating: null,
      });

      return album.id;
    });
  } catch (error) {
    console.error("Could not create custom album", error);
    return { status: "error", message: "Could not create the custom entry." };
  }

  revalidatePath("/");
  await scheduleSubsonicPlaylistSync(user.id);
  redirect(`/album/${albumId}`);
}
