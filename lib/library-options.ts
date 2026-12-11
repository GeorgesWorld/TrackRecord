import type { LibrarySort } from "@/lib/library";

export const librarySortDirections = ["asc", "desc"] as const;

export type LibrarySortDirection = (typeof librarySortDirections)[number];

export const libraryLayouts = ["gallery", "list", "table"] as const;

export type LibraryLayout = (typeof libraryLayouts)[number];

export function isLibraryLayout(value: unknown): value is LibraryLayout {
  return (
    typeof value === "string" &&
    (libraryLayouts as readonly string[]).includes(value)
  );
}

/**
 * The direction each sort uses until the user asks for the other one. A–Z and
 * Artist read best ascending; everything else starts with the newest, highest
 * or latest.
 */
export const defaultSortDirections: Record<
  LibrarySort,
  LibrarySortDirection
> = {
  az: "asc",
  updated: "desc",
  rated: "desc",
  rating: "desc",
  artist: "asc",
  year: "desc",
  added: "desc",
};

export function isSortDirection(
  value: unknown,
): value is LibrarySortDirection {
  return (
    typeof value === "string" &&
    (librarySortDirections as readonly string[]).includes(value)
  );
}
