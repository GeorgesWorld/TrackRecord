export function ratingNumber(
  rating: string | null | undefined,
): number | null {
  if (!rating) return null;
  const value = Number(rating);
  return Number.isFinite(value) ? value : null;
}

/** Heart and desert island both count as "loved". */
export function isLoved(rating: string | null | undefined): boolean {
  const value = ratingNumber(rating);
  return value !== null && value >= 6;
}

export function isDesertIsland(rating: string | null | undefined): boolean {
  return ratingNumber(rating) === 7;
}

/** Loved albums (heart or desert island) display as five stars. */
export function displayStars(rating: string | null | undefined): number {
  const value = ratingNumber(rating);
  if (value === null) return 0;
  return value >= 6 ? 5 : value;
}

export function formatStars(value: number): string {
  const full = Math.floor(value);
  const half = value - full >= 0.5;
  return `${"★".repeat(full)}${half ? "½" : ""}`;
}

export function ratingAriaLabel(rating: string): string {
  const value = ratingNumber(rating);
  if (value === null) return "Not rated";
  if (value === 7) return "Desert Island Disk, loved, five stars";
  if (value === 6) return "Loved, five stars";
  return `${value} star${value === 1 ? "" : "s"}`;
}
