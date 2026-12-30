import "server-only";

import { and, eq, gte, isNotNull, isNull, lt, or } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import {
  albums,
  dismissedSuggestions,
  discoverySnapshots,
  entries,
  users,
} from "@/lib/db/schema";
import {
  listenBrainzHeaders,
  listenBrainzListensUrl,
} from "@/lib/integrations/listenbrainz";
import type { AlbumSearchResult } from "@/lib/musicbrainz/types";
import {
  browseArtistReleaseGroups,
  coverArtUrl,
  getReleaseGroup,
} from "@/lib/musicbrainz/client";
import { enqueueJob } from "@/lib/jobs/queue";
import { getSettings, type ReleaseThreshold, type Settings } from "@/lib/settings";
import { findUserById } from "@/lib/users";

export type DiscoveryAlbum = AlbumSearchResult & {
  reason: string;
  listenCount?: number;
};

export type Discovery = {
  recommendations: DiscoveryAlbum[];
  releases: DiscoveryAlbum[];
  notices: string[];
};

export type DiscoveryResult = {
  discovery: Discovery;
  /** True while a refresh is running or queued, so the page can poll for it. */
  refreshing: boolean;
};

type SnapshotPayload = Discovery;

const MAX_RECOMMENDATIONS = 6;
const MAX_ALERT_ARTISTS = 8;
const MAX_RELEASES = 8;

/** How long a stored discovery result is served before a background refresh. */
const SNAPSHOT_TTL_MS = 15 * 60 * 1000;
/** A claim older than this is treated as abandoned, e.g. after a restart. */
const REFRESH_LOCK_MS = 5 * 60 * 1000;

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

function emptyDiscovery(): Discovery {
  return { recommendations: [], releases: [], notices: [] };
}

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

  return new Set(
    rows
      .map((row) => row.mbid)
      .filter((mbid): mbid is string => Boolean(mbid)),
  );
}

/** Release groups the user has hidden from both suggestion lists. */
async function getHiddenMbids(userId: string): Promise<Set<string>> {
  const rows = await getDb()
    .select({ mbid: dismissedSuggestions.mbid })
    .from(dismissedSuggestions)
    .where(eq(dismissedSuggestions.userId, userId));

  return new Set(rows.map((row) => row.mbid));
}

/** Count used by Settings to offer a restore action. */
export async function getHiddenSuggestionCount(userId: string): Promise<number> {
  return (await getHiddenMbids(userId)).size;
}

async function loadRecommendations(
  username: string,
  token: string,
  tracked: Set<string>,
  minListens: number,
): Promise<DiscoveryAlbum[]> {
  const cacheKey = `${username}|${minListens}|${token ? "token" : "public"}`;
  const cached = recommendationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.albums.filter((album) => !tracked.has(album.mbid));
  }

  const response = await fetch(listenBrainzListensUrl(username, 100), {
    headers: listenBrainzHeaders(token),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`ListenBrainz returned ${response.status}`);
  }

  const data = (await response.json()) as {
    payload?: { listens?: ListenBrainzListen[] };
  };
  const counts = new Map<string, number>();

  for (const listen of data.payload?.listens ?? []) {
    const mbid = listen.track_metadata?.additional_info?.release_group_mbid;
    if (!mbid) continue;
    counts.set(mbid, (counts.get(mbid) ?? 0) + 1);
  }

  const candidates = [...counts.entries()]
    .filter(([, count]) => count >= minListens)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_RECOMMENDATIONS);

  const discovered: DiscoveryAlbum[] = [];
  for (const [mbid, count] of candidates) {
    try {
      const details = await getReleaseGroup(mbid, {
        priority: "background",
      });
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

  recommendationCache.set(cacheKey, {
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
  windowMonths: number,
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

  const cutoff = new Date();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - windowMonths);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  const cutoffYear = cutoff.getUTCFullYear();

  function releasedRecently(result: AlbumSearchResult): boolean {
    if (result.releaseDate) {
      const date =
        result.releaseDate.length === 4
          ? `${result.releaseDate}-01-01`
          : result.releaseDate.slice(0, 10);
      return date >= cutoffIso;
    }
    // Fall back to the year when MusicBrainz only knows the year.
    return result.year !== null && result.year >= cutoffYear;
  }

  const releases: DiscoveryAlbum[] = [];

  for (const artist of artists) {
    if (!artist.artistMbid) continue;

    try {
      const results = await loadArtistReleases(artist.artistMbid);
      const fresh = results
        .filter(
          (result) =>
            !tracked.has(result.mbid) &&
            releasedRecently(result) &&
            (result.primaryType === null || result.primaryType === "Album"),
        )
        .sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""))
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

/**
 * Fetches suggestions from ListenBrainz and MusicBrainz. The caller decides
 * when this runs; it is never part of a page response.
 */
async function buildDiscovery(
  userId: string,
  settings: Settings,
): Promise<SnapshotPayload> {
  const notices: string[] = [];
  const tracked = await getTrackedMbids(userId);

  let recommendations: DiscoveryAlbum[] = [];
  if (settings.listenbrainzUsername) {
    try {
      recommendations = await loadRecommendations(
        settings.listenbrainzUsername,
        settings.listenbrainzToken,
        tracked,
        settings.recommendationMinListens,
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
      settings.newReleaseWindowMonths,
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

/**
 * Claims the refresh for this user and replaces the stored snapshot. Claiming
 * is a conditional update, so concurrent requests and multiple app instances
 * only ever run one refresh.
 */
async function refreshDiscovery(
  userId: string,
  settings: Settings,
): Promise<void> {
  const db = getDb();

  // The claim below needs an existing row; create an empty one on first use.
  await db
    .insert(discoverySnapshots)
    .values({ userId, payload: emptyDiscovery() })
    .onConflictDoNothing();

  const staleLock = new Date(Date.now() - REFRESH_LOCK_MS);
  const [claimed] = await db
    .update(discoverySnapshots)
    .set({ refreshingSince: new Date() })
    .where(
      and(
        eq(discoverySnapshots.userId, userId),
        or(
          isNull(discoverySnapshots.refreshingSince),
          lt(discoverySnapshots.refreshingSince, staleLock),
        ),
      ),
    )
    .returning({ userId: discoverySnapshots.userId });

  if (!claimed) return;

  try {
    const payload = await buildDiscovery(userId, settings);
    await db
      .update(discoverySnapshots)
      .set({ payload, refreshedAt: new Date(), refreshingSince: null })
      .where(eq(discoverySnapshots.userId, userId));
  } catch (error) {
    console.error("Discovery refresh failed", error);
    await db
      .update(discoverySnapshots)
      .set({ refreshingSince: null })
      .where(eq(discoverySnapshots.userId, userId));
  }
}

/** Worker handler: rebuilds one user's snapshot from their saved settings. */
export async function refreshDiscoveryForUser(userId: string): Promise<void> {
  // A queued job can outlive the account that created it.
  if (!(await findUserById(userId))) return;

  const settings = await getSettings(userId);
  await refreshDiscovery(userId, settings);
}

/**
 * Returns releases from the stored snapshot, refreshing it first when it is
 * stale. Used by the email digest so new-release alerts are current.
 */
export async function getFreshDiscoveryReleases(
  userId: string,
): Promise<DiscoveryAlbum[]> {
  const db = getDb();
  const settings = await getSettings(userId);
  const now = Date.now();

  const readSnapshot = async () => {
    const [snapshot] = await db
      .select({
        payload: discoverySnapshots.payload,
        refreshedAt: discoverySnapshots.refreshedAt,
        refreshingSince: discoverySnapshots.refreshingSince,
      })
      .from(discoverySnapshots)
      .where(eq(discoverySnapshots.userId, userId))
      .limit(1);
    return snapshot;
  };

  let snapshot = await readSnapshot();
  const stale =
    !snapshot?.refreshedAt ||
    now - snapshot.refreshedAt.getTime() > SNAPSHOT_TTL_MS;
  const running =
    snapshot?.refreshingSince != null &&
    now - snapshot.refreshingSince.getTime() < REFRESH_LOCK_MS;

  if (stale && !running) {
    await refreshDiscovery(userId, settings);
    snapshot = await readSnapshot();
  }

  return readPayload(snapshot?.payload).releases;
}

/** Queues a refresh; the durable worker performs the network work. */
async function scheduleRefresh(userId: string): Promise<void> {
  try {
    await enqueueJob(
      "discovery.refresh",
      { userId },
      { dedupeKey: `discovery:${userId}` },
    );
  } catch (error) {
    console.error("Could not queue discovery refresh", error);
  }
}

/**
 * Drops the stored snapshot and queues a fresh one. Used when integration
 * settings change, so the next visit never serves suggestions built from the
 * old configuration.
 */
export async function resetDiscovery(userId: string): Promise<void> {
  await getDb()
    .delete(discoverySnapshots)
    .where(eq(discoverySnapshots.userId, userId));

  await scheduleRefresh(userId);
}

/**
 * Queues a refresh for every user whose snapshot is past its TTL. The worker
 * does the network work, and the database claim in refreshDiscovery keeps
 * concurrent workers from refreshing the same user twice.
 */
export async function refreshStaleDiscovery(): Promise<void> {
  const db = getDb();
  const trackedUsers = await db.select({ id: users.id }).from(users);
  const now = Date.now();

  for (const user of trackedUsers) {
    try {
      const [snapshot] = await db
        .select({
          refreshedAt: discoverySnapshots.refreshedAt,
          refreshingSince: discoverySnapshots.refreshingSince,
        })
        .from(discoverySnapshots)
        .where(eq(discoverySnapshots.userId, user.id))
        .limit(1);

      const stale =
        !snapshot?.refreshedAt ||
        now - snapshot.refreshedAt.getTime() > SNAPSHOT_TTL_MS;
      const running =
        snapshot?.refreshingSince != null &&
        now - snapshot.refreshingSince.getTime() < REFRESH_LOCK_MS;

      if (!stale || running) continue;

      await enqueueJob(
        "discovery.refresh",
        { userId: user.id },
        { dedupeKey: `discovery:${user.id}` },
      );
    } catch (error) {
      console.error("Scheduled discovery refresh failed", user.id, error);
    }
  }
}

function readPayload(value: unknown): SnapshotPayload {
  if (!value || typeof value !== "object") return emptyDiscovery();
  const candidate = value as Partial<SnapshotPayload>;
  return {
    recommendations: Array.isArray(candidate.recommendations)
      ? candidate.recommendations
      : [],
    releases: Array.isArray(candidate.releases) ? candidate.releases : [],
    notices: Array.isArray(candidate.notices) ? candidate.notices : [],
  };
}

function withoutHidden(
  payload: SnapshotPayload,
  tracked: Set<string>,
  hidden: Set<string>,
): Discovery {
  const visible = (album: DiscoveryAlbum) =>
    !tracked.has(album.mbid) && !hidden.has(album.mbid);

  return {
    recommendations: payload.recommendations.filter(visible),
    releases: payload.releases.filter(visible),
    notices: payload.notices,
  };
}

/**
 * Returns the last stored suggestions immediately and refreshes them in the
 * background when they are missing or older than the snapshot TTL. Track a
 * Record therefore never waits on ListenBrainz or MusicBrainz.
 */
export async function getDiscovery(userId: string): Promise<DiscoveryResult> {
  const now = Date.now();
  const [[snapshot], tracked, hidden] = await Promise.all([
    getDb()
      .select()
      .from(discoverySnapshots)
      .where(eq(discoverySnapshots.userId, userId))
      .limit(1),
    getTrackedMbids(userId),
    getHiddenMbids(userId),
  ]);

  const refreshingSince = snapshot?.refreshingSince?.getTime() ?? null;
  const refreshRunning =
    refreshingSince !== null && now - refreshingSince < REFRESH_LOCK_MS;
  const stale =
    !snapshot?.refreshedAt || now - snapshot.refreshedAt.getTime() > SNAPSHOT_TTL_MS;

  if (stale && !refreshRunning) {
    await scheduleRefresh(userId);
  }

  return {
    discovery: withoutHidden(readPayload(snapshot?.payload), tracked, hidden),
    refreshing: stale || refreshRunning,
  };
}
