import { getTrackedAlbumIdsByMbid } from "@/lib/albums";
import { getCurrentUser } from "@/lib/auth/session";
import { getArtistDiscography } from "@/lib/musicbrainz/client";
import {
  musicBrainzErrorResponse,
  pickMusicBrainzError,
} from "@/lib/musicbrainz/errors";
import type { SearchAlbumResult } from "@/lib/musicbrainz/types";

export const dynamic = "force-dynamic";

const MBID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function typeRank(type: string | null): number {
  if (type === "Album") return 0;
  if (type === "EP") return 1;
  if (type === "Single") return 2;
  return 3;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mbid: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { mbid } = await params;
  if (!MBID_PATTERN.test(mbid)) {
    return Response.json({ error: "Invalid artist id" }, { status: 400 });
  }

  try {
    const releases = await getArtistDiscography(mbid, {
      signal: request.signal,
    });
    const sorted = [...releases].sort(
      (left, right) =>
        typeRank(left.primaryType) - typeRank(right.primaryType) ||
        (right.releaseDate ?? "").localeCompare(left.releaseDate ?? "") ||
        left.title.localeCompare(right.title),
    );
    const tracked = await getTrackedAlbumIdsByMbid(
      user.id,
      sorted.map((release) => release.mbid),
    );
    const results: SearchAlbumResult[] = sorted.map((release) => ({
      ...release,
      trackedAlbumId: tracked.get(release.mbid) ?? null,
    }));
    return Response.json({ releases: results });
  } catch (error) {
    const typed = pickMusicBrainzError([error]);
    if (typed?.kind !== "aborted") {
      console.error("Artist discography failed", {
        kind: typed?.kind ?? "unknown",
        status: typed?.status,
      });
    }
    return musicBrainzErrorResponse(
      error,
      "Could not load the discography. Try again in a moment.",
    );
  }
}
