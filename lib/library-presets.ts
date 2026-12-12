import { collectionStatusLabels } from "@/lib/collection";
import type {
  LibrarySort,
  LibraryStats,
  LibraryView,
} from "@/lib/library";
import type { LibrarySortDirection } from "@/lib/library-options";

export type ViewPreset = {
  id: string;
  label: string;
  view: LibraryView;
  sort?: LibrarySort;
  count: (stats: LibraryStats) => number;
};

export const viewPresets: ViewPreset[] = [
  { id: "all", label: "All", view: "all", count: (stats) => stats.total },
  {
    id: "rating",
    label: "Rated",
    view: "listened",
    sort: "rating",
    count: (stats) => stats.listened,
  },
  {
    id: "recent",
    label: "Recently Rated",
    view: "listened",
    sort: "rated",
    count: (stats) => stats.rated,
  },
  {
    id: "loved",
    label: "♥ Loved",
    view: "loved",
    count: (stats) => stats.loved,
  },
  {
    id: "island",
    label: "🏝 Desert Island Disk",
    view: "island",
    count: (stats) => stats.island,
  },
  {
    id: "later",
    label: "Listen Later",
    view: "want",
    sort: "added",
    count: (stats) => stats.want,
  },
  {
    id: "owned",
    label: collectionStatusLabels.owned,
    view: "owned",
    count: (stats) => stats.owned,
  },
  {
    id: "wanted",
    label: collectionStatusLabels.wanted,
    view: "wanted",
    count: (stats) => stats.wanted,
  },
];

export const sortOptions: { value: LibrarySort; label: string }[] = [
  { value: "az", label: "A–Z" },
  { value: "rating", label: "Rating" },
  { value: "artist", label: "Artist" },
  { value: "year", label: "Year" },
  { value: "rated", label: "Date Rated" },
  { value: "added", label: "Date Added" },
  { value: "updated", label: "Date Updated" },
];

export const viewLabels: Record<LibraryView, string> = {
  all: "All",
  listened: "Listened",
  want: "Listen Later",
  loved: "♥ Loved",
  island: "🏝 Desert Island Disk",
  owned: collectionStatusLabels.owned,
  wanted: collectionStatusLabels.wanted,
};

/** The wall opens on the most recently rated records, like the home preset. */
export const wallDefaults: {
  view: LibraryView;
  sort: LibrarySort;
  direction: LibrarySortDirection;
} = {
  view: "listened",
  sort: "rated",
  direction: "desc",
};
