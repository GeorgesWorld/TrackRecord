import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { albums } from "@/lib/db/schema";
import { coverArtUrl, getReleaseGroup } from "@/lib/musicbrainz/client";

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
