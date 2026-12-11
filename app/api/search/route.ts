import { getCurrentUser } from "@/lib/auth/session";
import {
  searchArtists,
  searchReleaseGroups,
} from "@/lib/musicbrainz/client";
import type { SearchResult } from "@/lib/musicbrainz/types";

export const dynamic = "force-dynamic";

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

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";

  if (query.length < 2) {
    return Response.json({ results: [] });
  }

  try {
    const [artistSearch, albumSearch] = await Promise.allSettled([
      searchArtists(query),
      searchReleaseGroups(query),
    ]);

    if (artistSearch.status === "rejected" && albumSearch.status === "rejected") {
      throw albumSearch.reason;
    }

    if (artistSearch.status === "rejected") {
      console.error("Artist search failed", artistSearch.reason);
    }
    if (albumSearch.status === "rejected") {
      console.error("Release-group search failed", albumSearch.reason);
    }

    const artists =
      artistSearch.status === "fulfilled" ? artistSearch.value : [];
    const results = albumSearch.status === "fulfilled" ? albumSearch.value : [];
    const albums = [...results].sort(
      (left, right) => albumPriority(left) - albumPriority(right),
    );

    const merged: SearchResult[] = [
      ...artists.map((artist) => ({ kind: "artist" as const, artist })),
      ...albums.map((album) => ({ kind: "album" as const, album })),
    ];
    merged.sort(
      (left, right) =>
        (right.kind === "artist" ? right.artist.score : right.album.score) -
        (left.kind === "artist" ? left.artist.score : left.album.score),
    );

    return Response.json({ results: merged });
  } catch (error) {
    console.error("MusicBrainz search failed", error);
    return Response.json(
      { error: "MusicBrainz search failed" },
      { status: 502 },
    );
  }
}
