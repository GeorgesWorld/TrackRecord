import { getTrackedAlbumIdsByMbid } from "@/lib/albums";
import { getCurrentUser } from "@/lib/auth/session";
import { getLibrary } from "@/lib/library";
import {
  MusicBrainzError,
  searchArtists,
  searchReleaseGroups,
} from "@/lib/musicbrainz/client";
import {
  musicBrainzErrorResponse,
  pickMusicBrainzError,
} from "@/lib/musicbrainz/errors";
import type {
  AlbumSearchResult,
  SearchAlbumResult,
  SearchResult,
} from "@/lib/musicbrainz/types";

export const dynamic = "force-dynamic";

type SearchKind = "all" | "album" | "artist" | "local";

function parseKind(value: string | null): SearchKind {
  if (value === "album" || value === "artist" || value === "local") {
    return value;
  }
  return "all";
}

/**
 * Keep MusicBrainz relevance order inside each tier, but surface albums ahead
 * of EPs, singles and other release types. Unknown types sit between albums and
 * the explicitly non-album types.
 */
function albumPriority(result: { primaryType: string | null }): number {
  if (result.primaryType === "Album") return 0;
  if (!result.primaryType) return 1;
  return 2;
}

function isTransientError(error: MusicBrainzError | null): boolean {
  return (
    error !== null &&
    (error.kind === "rate_limit" ||
      error.kind === "unavailable" ||
      error.kind === "timeout" ||
      error.kind === "network")
  );
}

async function localAlbumMatches(
  userId: string,
  query: string,
): Promise<SearchResult[]> {
  const { albums } = await getLibrary({
    view: "all",
    sort: "rating",
    q: query,
  });

  return albums
    .filter((album) => album.mbid !== null)
    .slice(0, 25)
    .map((album) => ({
      kind: "album" as const,
      album: {
        mbid: album.mbid as string,
        title: album.title,
        artist: album.artist,
        artistMbid: album.artistMbid,
        year: album.year,
        releaseDate: null,
        primaryType: album.primaryType,
        secondaryTypes: [],
        coverUrl: album.coverUrl ?? "",
        score: 0,
        trackedAlbumId: album.albumId,
      },
    }));
}

async function albumResultsFor(
  userId: string,
  results: AlbumSearchResult[],
): Promise<SearchAlbumResult[]> {
  const cleaned = [...results]
    .sort(
      (left, right) =>
        right.score - left.score ||
        albumPriority(left) - albumPriority(right),
    )
    .map((album) => album);
  const tracked = await getTrackedAlbumIdsByMbid(
    userId,
    cleaned.map((album) => album.mbid),
  );
  return cleaned.map((album) => ({
    ...album,
    trackedAlbumId: tracked.get(album.mbid) ?? null,
  }));
}

async function handleAlbumSearch(
  request: Request,
  userId: string,
  query: string,
): Promise<Response> {
  try {
    const results = await searchReleaseGroups(query, 25, {
      signal: request.signal,
    });
    const albums = await albumResultsFor(userId, results);
    const response: SearchResult[] = albums.map((album) => ({
      kind: "album",
      album,
    }));
    return Response.json({ results: response });
  } catch (error) {
    if (request.signal.aborted) {
      return Response.json({ error: "Request cancelled" }, { status: 499 });
    }
    const typed = pickMusicBrainzError([error]);
    if (isTransientError(typed)) {
      const local = await localAlbumMatches(userId, query);
      if (local.length > 0) {
        return Response.json({
          results: local,
          notice:
            "MusicBrainz is temporarily unavailable. Showing matches from your TrackRecord.",
        });
      }
    }
    console.error("Release-group search failed", {
      kind: typed?.kind ?? "unknown",
      status: typed?.status,
    });
    return musicBrainzErrorResponse(error, "MusicBrainz search failed");
  }
}

async function handleArtistSearch(
  request: Request,
  query: string,
): Promise<Response> {
  try {
    const artists = await searchArtists(query, 5, {
      signal: request.signal,
    });
    const response: SearchResult[] = artists.map((artist) => ({
      kind: "artist",
      artist,
    }));
    return Response.json({ results: response });
  } catch (error) {
    if (request.signal.aborted) {
      return Response.json({ error: "Request cancelled" }, { status: 499 });
    }
    const typed = pickMusicBrainzError([error]);
    console.error("Artist search failed", {
      kind: typed?.kind ?? "unknown",
      status: typed?.status,
    });
    return musicBrainzErrorResponse(error, "MusicBrainz search failed");
  }
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  const kind = parseKind(searchParams.get("kind"));

  if (query.length < 2) {
    return Response.json({ results: [] });
  }

  if (kind === "local") {
    return Response.json({
      results: await localAlbumMatches(user.id, query),
    });
  }
  if (kind === "album") {
    return handleAlbumSearch(request, user.id, query);
  }
  if (kind === "artist") {
    return handleArtistSearch(request, query);
  }

  const [albumSearch, artistSearch] = await Promise.allSettled([
    searchReleaseGroups(query, 25, { signal: request.signal }),
    searchArtists(query, 5, { signal: request.signal }),
  ]);

  if (
    artistSearch.status === "rejected" &&
    albumSearch.status === "rejected"
  ) {
    if (request.signal.aborted) {
      return Response.json({ error: "Request cancelled" }, { status: 499 });
    }
    const error = pickMusicBrainzError([
      artistSearch.reason,
      albumSearch.reason,
    ]);
    console.error("MusicBrainz search failed", {
      artistStatus: artistSearch.status,
      albumStatus: albumSearch.status,
      kind: error?.kind ?? "unknown",
      status: error?.status,
    });

    if (isTransientError(error)) {
      const local = await localAlbumMatches(user.id, query);
      if (local.length > 0) {
        return Response.json({
          results: local,
          notice:
            "MusicBrainz is temporarily unavailable. Showing matches from your TrackRecord.",
        });
      }
    }

    return musicBrainzErrorResponse(error, "MusicBrainz search failed");
  }

  let notice: string | undefined;

  if (artistSearch.status === "rejected") {
    if (!(artistSearch.reason instanceof MusicBrainzError)) {
      console.error("Artist search failed", artistSearch.reason);
    } else if (artistSearch.reason.kind !== "aborted") {
      console.warn("Artist search failed", {
        kind: artistSearch.reason.kind,
        status: artistSearch.reason.status,
      });
    }
    notice = "Artist results are unavailable right now.";
  }

  if (albumSearch.status === "rejected") {
    if (!(albumSearch.reason instanceof MusicBrainzError)) {
      console.error("Release-group search failed", albumSearch.reason);
    } else if (albumSearch.reason.kind !== "aborted") {
      console.warn("Release-group search failed", {
        kind: albumSearch.reason.kind,
        status: albumSearch.reason.status,
      });
    }
    notice = "Album results are unavailable right now.";
  }

  const artists =
    artistSearch.status === "fulfilled" ? artistSearch.value : [];
  const rawAlbums =
    albumSearch.status === "fulfilled" ? albumSearch.value : [];
  const albums = [...rawAlbums].sort(
    (left, right) =>
      right.score - left.score ||
      albumPriority(left) - albumPriority(right),
  );
  const tracked = await getTrackedAlbumIdsByMbid(
    user.id,
    albums.map((album) => album.mbid),
  );
  const trackedAlbums: SearchAlbumResult[] = albums.map((album) => ({
    ...album,
    trackedAlbumId: tracked.get(album.mbid) ?? null,
  }));

  const merged: SearchResult[] = [
    ...artists.map((artist) => ({ kind: "artist" as const, artist })),
    ...trackedAlbums.map((album) => ({ kind: "album" as const, album })),
  ];
  merged.sort(
    (left, right) =>
      (right.kind === "artist" ? right.artist.score : right.album.score) -
      (left.kind === "artist" ? left.artist.score : left.album.score),
  );

  return Response.json({
    results: merged,
    ...(notice ? { notice } : {}),
  });
}
