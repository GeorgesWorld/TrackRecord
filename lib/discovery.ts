import "server-only";

import { and, eq, gte, isNotNull } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { albums, entries } from "@/lib/db/schema";
import type { AlbumSearchResult } from "@/lib/musicbrainz/types";
import {
  browseArtistReleaseGroups,
  coverArtUrl,
  getReleaseGroup,
} from "@/lib/musicbrainz/client";
import type { ReleaseThreshold, Settings } from "@/lib/settings";

export type DiscoveryAlbum = AlbumSearchResult & {
  reason: string;
  listenCount?: number;
};

export type Discovery = {
  recommendations: DiscoveryAlbum[];
  releases: DiscoveryAlbum[];
  notices: string[];
};

const LISTENBRAINZ_BASE = "https://api.listenbrainz.org/1";
const USER_AGENT =
  "TrackRecord/0.1 (https://github.com/GeorgesWorld/CrateMaster)";
const RECOMMENDATION_MIN_LISTENS = 3;
const MAX_RECOMMENDATIONS = 6;
const MAX_ALERT_ARTISTS = 8;
const MAX_RELEASES = 8;
const RECENT_YEARS = 1;

const recommendationCache = new Map<
  string,
  { expiresAt: number; albums: DiscoveryAlbum[] }
>();
const artistReleaseCache = new Map<
  string,
  { expiresAt: number; results: AlbumSearchResult[] }
>();

type ListenBrainzListen = {
  track_metadata?: {
    artist_name?: string;
    release_name?: string;
    additional_info?: {
      release_group_mbid?: string;
      artist_mbids?: string[];
    };
  };
};

function thresholdRating(threshold: ReleaseThreshold): string {
  switch (threshold) {
    case "3":
      return "3.0";
    case "4":
      return "4.0";
    case "5":
      return "5.0";
    case "island":
      return "7.0";
    case "loved":
    default:
      return "6.0";
  }
}

async function getTrackedMbids(userId: string): Promise<Set<string>> {
  const rows = await getDb()
    .select({ mbid: albums.mbid })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(eq(entries.userId, userId));

  return new Set(rows.map((row) => row.mbid));
}

async function loadRecommendations(
  username: string,
  tracked: Set<string>,
): Promise<DiscoveryAlbum[]> {
  const cached = recommendationCache.get(username);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.albums.filter((album) => !tracked.has(album.mbid));
  }

  const response = await fetch(
    `${LISTENBRAINZ_BASE}/user/${encodeURIComponent(username)}/listens?count=100`,
    {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    throw new Error(`ListenBrainz returned ${response.status}`);
  }

  const data = (await response.json()) as { payload?: { listens?: ListenBrainzListen[] } };
  const counts = new Map<string, number>();

  for (const listen of data.payload?.listens ?? []) {
    const mbid = listen.track_metadata?.additional_info?.release_group_mbid;
    if (!mbid) continue;
    counts.set(mbid, (counts.get(mbid) ?? 0) + 1);
  }

  const candidates = [...counts.entries()]
    .filter(([, count]) => count >= RECOMMENDATION_MIN_LISTENS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_RECOMMENDATIONS);

  const discovered: DiscoveryAlbum[] = [];
  for (const [mbid, count] of candidates) {
    try {
      const details = await getReleaseGroup(mbid);
      discovered.push({
        mbid: details.mbid,
        title: details.title,
        artist: details.artist,
        artistMbid: details.artistMbid,
        year: details.year,
        primaryType: details.primaryType,
        coverUrl: coverArtUrl(details.mbid),
        score: 0,
        listenCount: count,
        reason: `${count} recent listens`,
      });
    } catch (error) {
      console.error("ListenBrainz recommendation lookup failed", mbid, error);
    }
  }

  recommendationCache.set(username, {
    expiresAt: Date.now() + 10 * 60 * 1000,
    albums: discovered,
  });

  return discovered.filter((album) => !tracked.has(album.mbid));
}

async function loadArtistReleases(
  artistMbid: string,
): Promise<AlbumSearchResult[]> {
  const cached = artistReleaseCache.get(artistMbid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  const results = await browseArtistReleaseGroups(artistMbid);
  artistReleaseCache.set(artistMbid, {
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    results,
  });
  return results;
}

async function loadReleaseAlerts(
  userId: string,
  threshold: ReleaseThreshold,
  tracked: Set<string>,
): Promise<DiscoveryAlbum[]> {
  const db = getDb();
  const artists = await db
    .selectDistinct({ artistMbid: albums.artistMbid, artist: albums.artist })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(
      and(
        eq(entries.userId, userId),
        isNotNull(albums.artistMbid),
        gte(entries.rating, thresholdRating(threshold)),
      ),
    )
    .limit(MAX_ALERT_ARTISTS);

  const cutoffYear = new Date().getFullYear() - RECENT_YEARS;
  const releases: DiscoveryAlbum[] = [];

  for (const artist of artists) {
    if (!artist.artistMbid) continue;

    try {
      const results = await loadArtistReleases(artist.artistMbid);
      const fresh = results
        .filter(
          (result) =>
            !tracked.has(result.mbid) &&
            result.year !== null &&
            result.year >= cutoffYear &&
            (result.primaryType === null || result.primaryType === "Album"),
        )
        .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
        .slice(0, Math.max(1, Math.ceil(MAX_RELEASES / artists.length)));

      for (const result of fresh) {
        releases.push({ ...result, reason: `New from ${artist.artist}` });
      }
    } catch (error) {
      console.error("Release alert lookup failed", artist.artistMbid, error);
    }

    if (releases.length >= MAX_RELEASES) break;
  }

  return releases.slice(0, MAX_RELEASES);
}

export async function getDiscovery(
  userId: string,
  settings: Settings,
): Promise<Discovery> {
  const notices: string[] = [];
  const tracked = await getTrackedMbids(userId);

  let recommendations: DiscoveryAlbum[] = [];
  if (settings.listenbrainzUsername) {
    try {
      recommendations = await loadRecommendations(
        settings.listenbrainzUsername,
        tracked,
      );
    } catch (error) {
      console.error("ListenBrainz recommendations failed", error);
      notices.push(
        "ListenBrainz could not be reached. Check the username in Settings and try again.",
      );
    }
  }

  let releases: DiscoveryAlbum[] = [];
  try {
    releases = await loadReleaseAlerts(
      userId,
      settings.releaseThreshold,
      tracked,
    );
  } catch (error) {
    console.error("New release alerts failed", error);
    notices.push("New release alerts could not be loaded right now.");
  }

  const recommended = new Set(recommendations.map((album) => album.mbid));
  const dedupedReleases = releases.filter(
    (album) => !recommended.has(album.mbid),
  );

  return {
    recommendations,
    releases: dedupedReleases,
    notices,
  };
}
