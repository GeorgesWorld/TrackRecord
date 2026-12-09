/**
 * Display names for collection membership.
 *
 * The database stores plain `owned` / `wanted` values; only the frontend uses
 * the themed wording. Keeping the mapping in one place makes a future
 * user-facing terminology toggle a change to this module alone.
 */
export const collectionStatusLabels = {
  owned: "In Vinyl Collection",
  wanted: "Vinyl Wanted",
} as const;

export type CollectionStatus = keyof typeof collectionStatusLabels;

export function collectionLabel(
  status: string | null | undefined,
): string | null {
  if (status === "owned" || status === "wanted") {
    return collectionStatusLabels[status];
  }
  return null;
}
