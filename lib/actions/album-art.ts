"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { readArtworkFile, removeAlbumArt, storeAlbumArt } from "@/lib/album-art";
import type {
  AlbumArtActionState,
  AlternativeCoversResult,
} from "@/lib/actions/types";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { albums } from "@/lib/db/schema";
import { coverArtUrl } from "@/lib/musicbrainz/client";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type CaaImage = {
  front?: boolean;
  image?: string;
  thumbnails?: Record<string, string>;
};

type CaaResponse = {
  images?: CaaImage[];
};

function allowedCoverUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    if (
      host === "coverartarchive.org" ||
      host.endsWith(".coverartarchive.org") ||
      host === "archive.org" ||
      host.endsWith(".archive.org")
    ) {
      url.protocol = "https:";
      return url.toString();
    }
  } catch {
    // Ignore malformed URLs.
  }
  return null;
}

export async function uploadAlbumArt(
  _previousState: AlbumArtActionState,
  formData: FormData,
): Promise<AlbumArtActionState> {
  await requireUser();

  const albumId = String(formData.get("albumId") ?? "").trim();
  if (!UUID_PATTERN.test(albumId)) {
    return { status: "error", message: "Album not found." };
  }

  const album = await getDb().query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album) {
    return { status: "error", message: "Album not found." };
  }

  const file = formData.get("artwork");
  if (
    typeof file !== "object" ||
    file === null ||
    typeof (file as File).arrayBuffer !== "function"
  ) {
    return { status: "error", message: "Choose an image file." };
  }

  const parsed = await readArtworkFile(file as File);
  if (!parsed.ok) {
    return { status: "error", message: parsed.message };
  }

  try {
    await storeAlbumArt(albumId, parsed.artwork);
  } catch (error) {
    console.error("Could not store album art", error);
    return { status: "error", message: "Could not save the album art." };
  }

  revalidatePath(`/album/${albumId}`);
  revalidatePath("/");
  revalidatePath("/wall");
  return { status: "saved", message: "Album art updated." };
}

export async function applyAlternativeCover(
  albumId: string,
  url: string,
): Promise<AlbumArtActionState> {
  await requireUser();
  if (!UUID_PATTERN.test(albumId)) {
    return { status: "error", message: "Album not found." };
  }

  const coverUrl = allowedCoverUrl(url);
  if (!coverUrl) {
    return { status: "error", message: "That cover address is not supported." };
  }

  const album = await getDb().query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album) {
    return { status: "error", message: "Album not found." };
  }

  try {
    await removeAlbumArt(albumId);
    await getDb()
      .update(albums)
      .set({ coverUrl })
      .where(eq(albums.id, albumId));
  } catch (error) {
    console.error("Could not update album cover", error);
    return { status: "error", message: "Could not update the album art." };
  }

  revalidatePath(`/album/${albumId}`);
  revalidatePath("/");
  revalidatePath("/wall");
  return { status: "saved", message: "Album art updated." };
}

export async function restoreMusicBrainzCover(
  albumId: string,
): Promise<AlbumArtActionState> {
  await requireUser();
  if (!UUID_PATTERN.test(albumId)) {
    return { status: "error", message: "Album not found." };
  }

  const album = await getDb().query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album) {
    return { status: "error", message: "Album not found." };
  }
  if (!album.mbid) {
    return {
      status: "error",
      message: "This custom album has no MusicBrainz cover.",
    };
  }

  try {
    await removeAlbumArt(albumId);
    await getDb()
      .update(albums)
      .set({ coverUrl: coverArtUrl(album.mbid) })
      .where(eq(albums.id, albumId));
  } catch (error) {
    console.error("Could not restore MusicBrainz cover", error);
    return { status: "error", message: "Could not restore the cover art." };
  }

  revalidatePath(`/album/${albumId}`);
  revalidatePath("/");
  revalidatePath("/wall");
  return { status: "saved", message: "MusicBrainz cover restored." };
}

export async function findAlternativeCovers(
  albumId: string,
): Promise<AlternativeCoversResult> {
  await requireUser();
  if (!UUID_PATTERN.test(albumId)) {
    return { status: "error", message: "Album not found." };
  }

  const album = await getDb().query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album) {
    return { status: "error", message: "Album not found." };
  }
  if (!album.mbid) {
    return {
      status: "empty",
      message: "Custom albums have no MusicBrainz cover options.",
    };
  }

  let response: Response;
  try {
    response = await fetch(
      `https://coverartarchive.org/release-group/${encodeURIComponent(album.mbid)}`,
      {
        headers: {
          "User-Agent":
            "TrackRecord/2.0 (https://github.com/GeorgesWorld/TrackRecord)",
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch (error) {
    console.error("Could not reach Cover Art Archive", error);
    return {
      status: "error",
      message: "Could not reach the Cover Art Archive. Try again shortly.",
    };
  }

  if (response.status === 404) {
    return {
      status: "empty",
      message: "The Cover Art Archive has no images for this album.",
    };
  }
  if (!response.ok) {
    return {
      status: "error",
      message: "The Cover Art Archive returned an error. Try again shortly.",
    };
  }

  let payload: CaaResponse;
  try {
    payload = (await response.json()) as CaaResponse;
  } catch {
    return { status: "error", message: "Could not read the Cover Art Archive response." };
  }

  const rawImages = Array.isArray(payload.images) ? payload.images : [];
  const sorted = rawImages
    .filter((image) => image && typeof image.image === "string")
    .sort((left, right) => Number(Boolean(right.front)) - Number(Boolean(left.front)));

  const covers: { full: string; thumb: string }[] = [];
  const seen = new Set<string>();

  for (const image of sorted) {
    const full = allowedCoverUrl(image.image as string);
    if (!full || seen.has(full)) continue;
    const thumbCandidate =
      image.thumbnails?.["500"] ??
      image.thumbnails?.["250"] ??
      image.thumbnails?.large ??
      full;
    const thumb = allowedCoverUrl(thumbCandidate) ?? full;
    seen.add(full);
    covers.push({ full, thumb });
    if (covers.length >= 12) break;
  }

  if (covers.length === 0) {
    return {
      status: "empty",
      message: "The Cover Art Archive has no usable images for this album.",
    };
  }

  return { status: "ready", covers };
}
