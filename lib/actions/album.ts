"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { albums, entries } from "@/lib/db/schema";
import {
  coverArtUrl,
  getReleaseGroup,
  getReleaseGroupTracklist,
} from "@/lib/musicbrainz/client";
import type { Track } from "@/lib/musicbrainz/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_GENRES = 8;
const MAX_GENRE_LENGTH = 40;

export type AlbumActionResult = {
  status: "saved" | "error";
  message: string;
  genres?: string[];
  trackCount?: number;
  tracks?: Track[];
};

const albumMetadataFields = [
  "title",
  "artist",
  "year",
  "primaryType",
  "coverUrl",
] as const;

export type AlbumMetadataField = (typeof albumMetadataFields)[number];

export type AlbumMetadataChange = {
  field: AlbumMetadataField;
  label: string;
  before: string | null;
  after: string | null;
};

export type AlbumMetadataPreviewResult =
  | { status: "ready"; changes: AlbumMetadataChange[] }
  | { status: "unchanged"; message: string }
  | { status: "error"; message: string };

export type AlbumMetadataApplyResult = {
  status: "saved" | "error";
  message: string;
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
  const user = await requireUser();
  const album = await loadAlbum(albumId);
  if (!album) return { status: "error", message: "Album not found." };
  if (!album.mbid) {
    return {
      status: "error",
      message: "This custom album is not linked to MusicBrainz.",
    };
  }

  try {
    const [details, libraryRows] = await Promise.all([
      getReleaseGroup(album.mbid),
      getDb()
        .select({ genres: albums.genres })
        .from(entries)
        .innerJoin(albums, eq(entries.albumId, albums.id))
        .where(and(eq(entries.userId, user.id), ne(albums.id, albumId))),
    ]);

    // MusicBrainz is the primary source, but only its three strongest genres
    // are used so patchy tags do not crowd out the user's own habits.
    const musicBrainzGenres = details.genres.slice(0, 3);

    const libraryCounts = new Map<string, { name: string; count: number }>();
    for (const row of libraryRows) {
      for (const raw of row.genres ?? []) {
        const name = raw.trim();
        if (!name) continue;
        const key = name.toLowerCase();
        const existing = libraryCounts.get(key);
        if (existing) existing.count += 1;
        else libraryCounts.set(key, { name, count: 1 });
      }
    }

    const libraryGenres = [...libraryCounts.values()]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .map((genre) => genre.name);

    const existing = new Set(
      album.genres.map((genre) => genre.toLowerCase()),
    );
    const suggestions = [...musicBrainzGenres, ...libraryGenres].filter(
      (genre) => {
        const key = genre.trim().toLowerCase();
        if (!key || existing.has(key)) return false;
        existing.add(key);
        return true;
      },
    );

    if (suggestions.length === 0) {
      return {
        status: "error",
        message:
          details.genres.length === 0 && libraryGenres.length === 0
            ? "No genre suggestions yet. MusicBrainz has none and your other albums do not either."
            : "Your genres already include every suggestion.",
        genres: album.genres,
      };
    }

    const merged = normalizeGenres([...album.genres, ...suggestions]);
    const added = merged.length - album.genres.length;

    await getDb()
      .update(albums)
      .set({ genres: merged })
      .where(eq(albums.id, albumId));

    revalidatePath(`/album/${albumId}`);
    revalidatePath("/");

    const sources = [
      musicBrainzGenres.length > 0 ? "MusicBrainz" : null,
      libraryGenres.length > 0 ? "your TrackRecord" : null,
    ]
      .filter(Boolean)
      .join(" and ");

    return {
      status: "saved",
      message:
        added > 0
          ? `Added ${added} genre${added === 1 ? "" : "s"} from ${sources}.`
          : `Genre limit reached (${MAX_GENRES}). Remove one to auto-fill more.`,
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
  if (!album.mbid) {
    return {
      status: "error",
      message: "This custom album is not linked to MusicBrainz.",
    };
  }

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
      tracks,
    };
  } catch (error) {
    console.error("Failed to fetch tracklist", error);
    return {
      status: "error",
      message: "Could not fetch the tracklist. Try again shortly.",
    };
  }
}

const metadataLabels: Record<AlbumMetadataField, string> = {
  title: "Title",
  artist: "Artist",
  year: "Year",
  primaryType: "Type",
  coverUrl: "Cover art",
};

function asText(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

export async function previewAlbumMetadata(
  albumId: string,
): Promise<AlbumMetadataPreviewResult> {
  await requireUser();
  const album = await loadAlbum(albumId);
  if (!album) return { status: "error", message: "Album not found." };
  if (!album.mbid) {
    return {
      status: "error",
      message: "This custom album is not linked to MusicBrainz.",
    };
  }

  try {
    const details = await getReleaseGroup(album.mbid);
    const nextValues: Record<AlbumMetadataField, string | number | null> = {
      title: details.title,
      artist: details.artist,
      year: details.year,
      primaryType: details.primaryType,
      coverUrl: coverArtUrl(details.mbid),
    };

    const changes: AlbumMetadataChange[] = albumMetadataFields
      .map((field) => ({
        field,
        label: metadataLabels[field],
        before: asText(album[field]),
        after: asText(nextValues[field]),
      }))
      .filter((change) => change.before !== change.after);

    if (changes.length === 0) {
      return {
        status: "unchanged",
        message: "MusicBrainz has nothing new for this album.",
      };
    }

    return { status: "ready", changes };
  } catch (error) {
    console.error("Failed to preview album metadata", error);
    return {
      status: "error",
      message: "Could not reach MusicBrainz. Try again shortly.",
    };
  }
}

export async function applyAlbumMetadata(
  albumId: string,
  fields: AlbumMetadataField[],
): Promise<AlbumMetadataApplyResult> {
  await requireUser();
  const album = await loadAlbum(albumId);
  if (!album) return { status: "error", message: "Album not found." };
  if (!album.mbid) {
    return {
      status: "error",
      message: "This custom album is not linked to MusicBrainz.",
    };
  }

  const requested = new Set(
    (Array.isArray(fields) ? fields : []).filter(
      (field): field is AlbumMetadataField =>
        (albumMetadataFields as readonly string[]).includes(field),
    ),
  );

  if (requested.size === 0) {
    return { status: "error", message: "Choose at least one field to update." };
  }

  try {
    const details = await getReleaseGroup(album.mbid);
    const update: {
      title?: string;
      artist?: string;
      artistMbid?: string | null;
      year?: number | null;
      primaryType?: string | null;
      coverUrl?: string;
      fetchedAt: Date;
    } = { fetchedAt: new Date() };

    if (requested.has("title")) update.title = details.title;
    if (requested.has("artist")) {
      update.artist = details.artist;
      update.artistMbid = details.artistMbid;
    }
    if (requested.has("year")) update.year = details.year;
    if (requested.has("primaryType")) update.primaryType = details.primaryType;
    if (requested.has("coverUrl")) update.coverUrl = coverArtUrl(details.mbid);

    await getDb().update(albums).set(update).where(eq(albums.id, albumId));

    revalidatePath(`/album/${albumId}`);
    revalidatePath("/");

    return {
      status: "saved",
      message: `Updated ${requested.size} field${requested.size === 1 ? "" : "s"} from MusicBrainz.`,
    };
  } catch (error) {
    console.error("Failed to apply album metadata", error);
    return {
      status: "error",
      message: "Could not update the album. Try again shortly.",
    };
  }
}
