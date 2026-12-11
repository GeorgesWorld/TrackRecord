import { getCurrentUser } from "@/lib/auth/session";
import { getArtistDiscography } from "@/lib/musicbrainz/client";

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
  _request: Request,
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
    const releases = await getArtistDiscography(mbid);
    const sorted = [...releases].sort(
      (left, right) =>
        typeRank(left.primaryType) - typeRank(right.primaryType) ||
        (right.releaseDate ?? "").localeCompare(left.releaseDate ?? "") ||
        left.title.localeCompare(right.title),
    );
    return Response.json({ releases: sorted });
  } catch (error) {
    console.error("Artist discography failed", error);
    return Response.json(
      { error: "Could not load the discography" },
      { status: 502 },
    );
  }
}
