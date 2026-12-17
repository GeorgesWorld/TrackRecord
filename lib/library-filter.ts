import type {
  LibraryAlbum,
  LibrarySort,
  LibraryView,
} from "@/lib/library";
import type { LibrarySortDirection } from "@/lib/library-options";
import { isDesertIsland, isLoved, ratingNumber } from "@/lib/rating";

export type WallFilterState = {
  view: LibraryView;
  sort: LibrarySort;
  direction: LibrarySortDirection;
};

function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/** Ascending comparison with nulls first; the caller flips it for desc. */
function compareNullableNumber(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a - b;
}

/** Ascending comparison with nulls first; the caller flips it for desc. */
function compareNullableDate(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a < b ? -1 : 1;
}

export function filterLibraryAlbums(
  albums: LibraryAlbum[],
  view: LibraryView,
): LibraryAlbum[] {
  switch (view) {
    case "listened":
      return albums.filter((album) => album.status === "listened");
    case "want":
      return albums.filter((album) => album.status === "want");
    case "loved":
      return albums.filter((album) => isLoved(album.rating));
    case "island":
      return albums.filter((album) => isDesertIsland(album.rating));
    case "owned":
      return albums.filter((album) => album.collectionStatus === "owned");
    case "wanted":
      return albums.filter((album) => album.collectionStatus === "wanted");
    case "all":
    default:
      return [...albums];
  }
}

export function sortLibraryAlbums(
  albums: LibraryAlbum[],
  sort: LibrarySort,
  direction: LibrarySortDirection,
): LibraryAlbum[] {
  const list = [...albums];
  const sign = direction === "asc" ? 1 : -1;

  list.sort((a, b) => {
    let result = 0;

    switch (sort) {
      case "az":
        result = compareText(a.title, b.title) || compareText(a.artist, b.artist);
        break;
      case "artist":
        result =
          compareText(a.artist, b.artist) || compareText(a.title, b.title);
        break;
      case "year":
        result =
          compareNullableNumber(a.year, b.year) ||
          compareText(a.artist, b.artist);
        break;
      case "rating":
        result =
          compareNullableNumber(ratingNumber(a.rating), ratingNumber(b.rating)) ||
          compareNullableDate(a.updatedAt, b.updatedAt);
        break;
      case "rated":
        result =
          compareNullableDate(a.ratedOn, b.ratedOn) ||
          compareNullableDate(a.createdAt, b.createdAt);
        break;
      case "added":
        result = compareNullableDate(a.createdAt, b.createdAt);
        break;
      case "updated":
      default:
        result = compareNullableDate(a.updatedAt, b.updatedAt);
        break;
    }

    return result * sign;
  });

  return list;
}

export function applyWallFilters(
  albums: LibraryAlbum[],
  state: WallFilterState,
): LibraryAlbum[] {
  const filtered = filterLibraryAlbums(albums, state.view);
  // Date Rated implies a rating, so Listen Later entries are excluded.
  const eligible =
    state.sort === "rated"
      ? filtered.filter((album) => album.status === "listened")
      : filtered;

  return sortLibraryAlbums(eligible, state.sort, state.direction);
}
