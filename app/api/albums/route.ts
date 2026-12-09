import { cacheAlbumFromMusicBrainz } from "@/lib/albums";
import { getCurrentUser } from "@/lib/auth/session";

const MBID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const mbid =
    typeof payload === "object" &&
    payload !== null &&
    "mbid" in payload &&
    typeof (payload as { mbid: unknown }).mbid === "string"
      ? (payload as { mbid: string }).mbid
      : null;

  if (!mbid || !MBID_PATTERN.test(mbid)) {
    return Response.json(
      { error: "A valid release-group mbid is required" },
      { status: 400 },
    );
  }

  try {
    const album = await cacheAlbumFromMusicBrainz(mbid);
    return Response.json({ album }, { status: 201 });
  } catch (error) {
    console.error("Failed to cache album", error);
    return Response.json(
      { error: "Could not fetch album metadata" },
      { status: 502 },
    );
  }
}
