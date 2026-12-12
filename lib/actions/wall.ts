"use server";

import { and, eq } from "drizzle-orm";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  albums,
  collectionItems,
  entries,
  entryTags,
  tags,
} from "@/lib/db/schema";
import type { Track } from "@/lib/musicbrainz/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type WallFavouriteTrack = {
  title: string;
  position: number | null;
};

export type WallAlbumDetail = {
  albumId: string;
  mbid: string;
  title: string;
  artist: string;
  artistMbid: string | null;
  year: number | null;
  primaryType: string | null;
  coverUrl: string | null;
  rating: string | null;
  status: string;
  review: string | null;
  listenedOn: string | null;
  ratedAt: string | null;
  createdAt: string;
  collectionStatus: string | null;
  genres: string[];
  tags: string[];
  favouriteTracks: WallFavouriteTrack[];
  tracklist: Track[];
  tracklistFetchedAt: string | null;
};

/**
 * Loads the extra sleeve contents on demand. The wall grid only carries the
 * lightweight library row; tracklists and reviews should not be in that payload.
 */
export async function getWallAlbumDetail(
  albumId: string,
): Promise<WallAlbumDetail | null> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(albumId)) return null;

  const db = getDb();
  const [row] = await db
    .select({
      entryId: entries.id,
      albumId: albums.id,
      mbid: albums.mbid,
      title: albums.title,
      artist: albums.artist,
      artistMbid: albums.artistMbid,
      year: albums.year,
      primaryType: albums.primaryType,
      coverUrl: albums.coverUrl,
      rating: entries.rating,
      status: entries.status,
      review: entries.review,
      listenedOn: entries.listenedOn,
      ratedAt: entries.ratedAt,
      createdAt: entries.createdAt,
      favouriteTracks: entries.favouriteTracks,
      genres: albums.genres,
      tracklist: albums.tracklist,
      tracklistFetchedAt: albums.tracklistFetchedAt,
      collectionStatus: collectionItems.status,
    })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .leftJoin(
      collectionItems,
      and(
        eq(collectionItems.userId, entries.userId),
        eq(collectionItems.albumId, entries.albumId),
      ),
    )
    .where(and(eq(entries.userId, user.id), eq(entries.albumId, albumId)))
    .limit(1);

  if (!row) return null;

  const tagRows = await db
    .select({ name: tags.name })
    .from(entryTags)
    .innerJoin(tags, eq(entryTags.tagId, tags.id))
    .where(eq(entryTags.entryId, row.entryId));

  const favouriteTracks = Array.isArray(row.favouriteTracks)
    ? (row.favouriteTracks as WallFavouriteTrack[])
    : [];
  const tracklist = Array.isArray(row.tracklist)
    ? (row.tracklist as Track[])
    : [];

  return {
    albumId: row.albumId,
    mbid: row.mbid,
    title: row.title,
    artist: row.artist,
    artistMbid: row.artistMbid,
    year: row.year,
    primaryType: row.primaryType,
    coverUrl: row.coverUrl,
    rating: row.rating,
    status: row.status,
    review: row.review,
    listenedOn: row.listenedOn,
    ratedAt: row.ratedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    collectionStatus: row.collectionStatus,
    genres: row.genres ?? [],
    tags: tagRows.map((tag) => tag.name),
    favouriteTracks,
    tracklist,
    tracklistFetchedAt: row.tracklistFetchedAt?.toISOString() ?? null,
  };
}
