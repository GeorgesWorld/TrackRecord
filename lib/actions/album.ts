"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { albums } from "@/lib/db/schema";
import {
  coverArtUrl,
  getReleaseGroup,
  getReleaseGroupTracklist,
} from "@/lib/musicbrainz/client";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_GENRES = 8;
const MAX_GENRE_LENGTH = 40;

export type AlbumActionResult = {
  status: "saved" | "error";
  message: string;
  genres?: string[];
  trackCount?: number;
};

function normalizeGenres(input: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of input) {
    const name = raw.trim().replace(/\s+/g, " ").slice(0, MAX_GENRE_LENGTH);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
    if (result.length >= MAX_GENRES) break;
  }

  return result;
}

async function loadAlbum(albumId: string) {
  if (!UUID_PATTERN.test(albumId)) return null;

  return getDb().query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
}

export async function saveGenres(
  albumId: string,
  genres: string[],
): Promise<AlbumActionResult> {
  await requireUser();
  const album = await loadAlbum(albumId);
  if (!album) return { status: "error", message: "Album not found." };

  const normalized = normalizeGenres(Array.isArray(genres) ? genres : []);

  try {
    await getDb()
      .update(albums)
      .set({ genres: normalized })
      .where(eq(albums.id, albumId));
  } catch (error) {
    console.error("Failed to save genres", error);
    return { status: "error", message: "Could not save genres." };
  }

  revalidatePath(`/album/${albumId}`);
  revalidatePath("/");

  return {
    status: "saved",
    message: normalized.length > 0 ? "Genres saved." : "Genres cleared.",
    genres: normalized,
  };
}

export async function autofillGenres(
  albumId: string,
): Promise<AlbumActionResult> {
  await requireUser();
  const album = await loadAlbum(albumId);
  if (!album) return { status: "error", message: "Album not found." };

  try {
    const details = await getReleaseGroup(album.mbid);

    if (details.genres.length === 0) {
      return {
        status: "error",
        message: "MusicBrainz has no genres for this album.",
        genres: album.genres,
      };
    }

    const merged = normalizeGenres([...album.genres, ...details.genres]);
    const added = merged.length - album.genres.length;
    const existing = new Set(
      album.genres.map((genre) => genre.toLowerCase()),
    );
    const missing = details.genres.filter(
      (genre) => !existing.has(genre.trim().toLowerCase()),
    );

    await getDb()
      .update(albums)
      .set({ genres: merged })
      .where(eq(albums.id, albumId));

    revalidatePath(`/album/${albumId}`);
    revalidatePath("/");

    const message =
      added > 0
        ? `Added ${added} genre${added === 1 ? "" : "s"} from MusicBrainz.`
        : missing.length > 0
          ? `Genre limit reached (${MAX_GENRES}). Remove one to auto-fill more.`
          : "Your genres already include everything MusicBrainz suggests.";

    return {
      status: "saved",
      message,
      genres: merged,
    };
  } catch (error) {
    console.error("Failed to auto-fill genres", error);
    return {
      status: "error",
      message: "Could not reach MusicBrainz. Try again shortly.",
      genres: album.genres,
    };
  }
}

export async function fetchTracklist(
  albumId: string,
): Promise<AlbumActionResult> {
  await requireUser();
  const album = await loadAlbum(albumId);
  if (!album) return { status: "error", message: "Album not found." };

  try {
    const tracks = await getReleaseGroupTracklist(album.mbid);

    if (tracks.length === 0) {
      return {
        status: "error",
        message: "MusicBrainz has no tracklist for this release group.",
      };
    }

    await getDb()
      .update(albums)
      .set({ tracklist: tracks, tracklistFetchedAt: new Date() })
      .where(eq(albums.id, albumId));

    revalidatePath(`/album/${albumId}`);

    return {
      status: "saved",
      message: `Fetched ${tracks.length} track${tracks.length === 1 ? "" : "s"}.`,
      trackCount: tracks.length,
    };
  } catch (error) {
    console.error("Failed to fetch tracklist", error);
    return {
      status: "error",
      message: "Could not fetch the tracklist. Try again shortly.",
    };
  }
}

export async function refreshAlbumMetadata(
  albumId: string,
): Promise<AlbumActionResult> {
  await requireUser();
  const album = await loadAlbum(albumId);
  if (!album) return { status: "error", message: "Album not found." };

  try {
    const details = await getReleaseGroup(album.mbid);

    await getDb()
      .update(albums)
      .set({
        title: details.title,
        artist: details.artist,
        artistMbid: details.artistMbid,
        year: details.year,
        primaryType: details.primaryType,
        coverUrl: coverArtUrl(details.mbid),
        fetchedAt: new Date(),
      })
      .where(eq(albums.id, albumId));

    revalidatePath(`/album/${albumId}`);
    revalidatePath("/");

    return {
      status: "saved",
      message: "Metadata refreshed from MusicBrainz.",
    };
  } catch (error) {
    console.error("Failed to refresh album metadata", error);
    return {
      status: "error",
      message: "Could not refresh from MusicBrainz. Try again shortly.",
    };
  }
}
