import { getCurrentUser } from "@/lib/auth/session";
import { searchReleaseGroups } from "@/lib/musicbrainz/client";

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
    const results = await searchReleaseGroups(query);
    const prioritized = [...results].sort(
      (left, right) => albumPriority(left) - albumPriority(right),
    );
    return Response.json({ results: prioritized });
  } catch (error) {
    console.error("MusicBrainz search failed", error);
    return Response.json(
      { error: "MusicBrainz search failed" },
      { status: 502 },
    );
  }
}
