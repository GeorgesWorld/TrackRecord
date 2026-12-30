import { and, eq, inArray } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { albums, entries } from "@/lib/db/schema";
import { enqueueJob } from "@/lib/jobs/queue";
import {
  coverArtUrl,
  getReleaseGroup,
  getReleaseGroupEnrichment,
} from "@/lib/musicbrainz/client";
import type { Track } from "@/lib/musicbrainz/types";

/**
 * Returns the cached album row for a MusicBrainz release group, fetching and
 * storing it first when it is not in the database yet.
 */
export async function cacheAlbumFromMusicBrainz(mbid: string) {
  const db = getDb();

  const cached = await db.query.albums.findFirst({
    where: eq(albums.mbid, mbid),
  });
  if (cached) return cached;

  const details = await getReleaseGroup(mbid);
  const values = {
    mbid: details.mbid,
    title: details.title,
    artist: details.artist,
    artistMbid: details.artistMbid,
    year: details.year,
    primaryType: details.primaryType,
    // Genres are manual-first: start empty and let the user auto-fill on demand.
    genres: [],
    coverUrl: coverArtUrl(details.mbid),
    fetchedAt: new Date(),
  };

  const [album] = await db
    .insert(albums)
    .values(values)
    .onConflictDoUpdate({ target: albums.mbid, set: values })
    .returning();

  return album;
}

/**
 * Fetches the tracklist and release-level sleeve details once per album.
 * Failures throw so the durable job can retry with its normal backoff.
 */
export async function enrichAlbumMetadata(albumId: string): Promise<void> {
  const db = getDb();
  const album = await db.query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album || !album.mbid) return;
  if (album.creditsFetchedAt && album.tracklistFetchedAt) return;

  const enrichment = await getReleaseGroupEnrichment(album.mbid);
  const now = new Date();
  const update: {
    label: string | null;
    catalogNumber: string | null;
    artworkCredit: string | null;
    creditsFetchedAt: Date;
    tracklist?: Track[];
    tracklistFetchedAt?: Date;
  } = {
    label: enrichment.label,
    catalogNumber: enrichment.catalogNumber,
    artworkCredit: enrichment.artworkCredit,
    creditsFetchedAt: now,
  };

  if (!album.tracklistFetchedAt) {
    update.tracklist = enrichment.tracks;
    update.tracklistFetchedAt = now;
  }

  await db.update(albums).set(update).where(eq(albums.id, albumId));
}

/** Maps result MBIDs to album ids already tracked by this user. */
export async function getTrackedAlbumIdsByMbid(
  userId: string,
  mbids: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(mbids.filter(Boolean))];
  if (unique.length === 0) return new Map();

  const rows = await getDb()
    .select({ mbid: albums.mbid, id: albums.id })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(
      and(eq(entries.userId, userId), inArray(albums.mbid, unique)),
    );

  const tracked = new Map<string, string>();
  for (const row of rows) {
    if (row.mbid) tracked.set(row.mbid, row.id);
  }
  return tracked;
}

/** Distinct genres already used by any album, for autocomplete inputs. */
export async function getExistingGenres(): Promise<string[]> {
  const rows = await getDb().select({ genres: albums.genres }).from(albums);
  const byKey = new Map<string, string>();

  for (const row of rows) {
    for (const raw of row.genres ?? []) {
      const name = raw.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, name);
    }
  }

  return [...byKey.values()].sort((left, right) => left.localeCompare(right));
}

/** Queues a background enrichment pass; duplicate pending work is ignored. */
export async function scheduleAlbumEnrichment(albumId: string): Promise<void> {
  await enqueueJob(
    "album.enrich",
    { albumId },
    { dedupeKey: `album-enrich:${albumId}` },
  );
}
