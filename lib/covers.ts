export type CoverSize = 250 | 500 | 1200;

const COVER_SIZE_PATTERN = /\/(front|back)-\d+$/;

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
