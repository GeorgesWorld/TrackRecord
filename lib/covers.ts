export type CoverSize = 250 | 500 | 1200;

const COVER_SIZE_PATTERN = /\/(front|back)-\d+$/;

/** Local proxy width buckets. Keep this list small so the disk cache stays focused. */
export const coverWidths = [96, 160, 240, 320, 480, 640, 960, 1280] as const;

export type CoverWidth = (typeof coverWidths)[number];

export function quantizeCoverWidth(width: number): CoverWidth {
  for (const candidate of coverWidths) {
    if (width <= candidate) return candidate;
  }
  return coverWidths[coverWidths.length - 1];
}

/** Rewrites a Cover Art Archive URL to another supported thumbnail size. */
export function coverUrlAtSize(
  url: string | null | undefined,
  size: CoverSize,
): string | null {
  if (!url) return null;
  if (!COVER_SIZE_PATTERN.test(url)) return url;
  return url.replace(COVER_SIZE_PATTERN, (_match, kind: string) => {
    return `/${kind}-${size}`;
  });
}

/**
 * Returns the preferred URL followed by smaller fallbacks. Cover Art Archive
 * usually has all three sizes, but an occasional older image only has 250.
 */
export function coverCandidates(
  url: string | null | undefined,
  requested: CoverSize,
): string[] {
  if (!url) return [];
  if (!COVER_SIZE_PATTERN.test(url)) return [url];

  const sizes: CoverSize[] =
    requested === 1200 ? [1200, 500, 250] : requested === 500 ? [500, 250] : [250];

  return sizes
    .map((size) => coverUrlAtSize(url, size))
    .filter((value): value is string => Boolean(value));
}

/** Deterministic content/version hash for a cover source URL. */
export function coverSourceHash(src: string): string {
  let left = 0x811c9dc5;
  let right = 0x9e3779b9;
  for (let index = 0; index < src.length; index += 1) {
    const code = src.charCodeAt(index);
    left = Math.imul(left ^ code, 0x01000193) >>> 0;
    right = Math.imul(right ^ code, 0x85ebca6b) >>> 0;
    right = ((right << 13) | (right >>> 19)) >>> 0;
  }
  return `${left.toString(16).padStart(8, "0")}${right
    .toString(16)
    .padStart(8, "0")}`;
}

export function isProxyableCoverSource(src: string | null | undefined): boolean {
  if (!src) return false;
  if (/^\/api\/album-art\/[0-9a-f-]{36}(?:\?|$)/i.test(src)) return true;

  try {
    const url = new URL(src);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    const host = url.hostname.toLowerCase();
    return (
      host === "coverartarchive.org" ||
      host.endsWith(".coverartarchive.org") ||
      host === "archive.org" ||
      host.endsWith(".archive.org")
    );
  } catch {
    return false;
  }
}

export function coverProxyUrl(src: string, width: number): string {
  const hash = coverSourceHash(src);
  const bucket = quantizeCoverWidth(width);
  return `/api/covers/${hash}/${bucket}?src=${encodeURIComponent(src)}`;
}

/** Custom `next/image` loader used by every cover component. */
export function coverImageLoader({
  src,
  width,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  return isProxyableCoverSource(src) ? coverProxyUrl(src, width) : src;
}
