import { getCurrentUser } from "@/lib/auth/session";
import {
  getCoverImage,
  isCoverWidth,
  type CoverFormat,
} from "@/lib/cover-cache";
import {
  coverSourceHash,
  isProxyableCoverSource,
} from "@/lib/covers";

export const dynamic = "force-dynamic";

const HASH_PATTERN = /^[0-9a-f]{16}$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ hash: string; width: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { hash, width: rawWidth } = await params;
  const width = Number(rawWidth);
  if (!HASH_PATTERN.test(hash) || !Number.isInteger(width) || !isCoverWidth(width)) {
    return Response.json({ error: "Invalid cover request" }, { status: 400 });
  }

  const src = new URL(request.url).searchParams.get("src") ?? "";
  if (!src || !isProxyableCoverSource(src) || coverSourceHash(src) !== hash) {
    return Response.json({ error: "Invalid cover source" }, { status: 400 });
  }

  const acceptsAvif =
    (request.headers.get("accept") ?? "").includes("image/avif");
  let format: CoverFormat = acceptsAvif && width >= 480 ? "avif" : "webp";
  let data = await getCoverImage(src, width, format);

  if (!data && format === "avif") {
    format = "webp";
    data = await getCoverImage(src, width, format);
  }

  if (!data) {
    return Response.json({ error: "Cover unavailable" }, { status: 404 });
  }

  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": format === "avif" ? "image/avif" : "image/webp",
      "Cache-Control": "private, max-age=31536000, immutable",
      Vary: "Accept",
    },
  });
}
