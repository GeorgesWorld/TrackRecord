import { getCurrentUser } from "@/lib/auth/session";
import { searchReleaseGroups } from "@/lib/musicbrainz/client";

export const dynamic = "force-dynamic";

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
    const results = await searchReleaseGroups(query);
    return Response.json({ results });
  } catch (error) {
    console.error("MusicBrainz search failed", error);
    return Response.json(
      { error: "MusicBrainz search failed" },
      { status: 502 },
    );
  }
}
