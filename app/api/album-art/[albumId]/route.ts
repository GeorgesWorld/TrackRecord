import { eq } from "drizzle-orm";

import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { albumArt } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ albumId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { albumId } = await params;
  if (!UUID_PATTERN.test(albumId)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const row = await getDb().query.albumArt.findFirst({
    where: eq(albumArt.albumId, albumId),
  });
  if (!row) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
