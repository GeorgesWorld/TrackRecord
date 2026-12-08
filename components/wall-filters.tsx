import Link from "next/link";

import { collectionStatusLabels } from "@/lib/collection";
import type {
  LibrarySort,
  LibraryStats,
  LibraryTag,
  LibraryView,
} from "@/lib/library";

type WallFiltersProps = {
  view: LibraryView;
  sort: LibrarySort;
  tag: string | null;
  stats: LibraryStats;
  tagCounts: LibraryTag[];
};

const viewOptions: {
  value: LibraryView;
  label: string;
  count: (stats: LibraryStats) => number;
}[] = [
  { value: "all", label: "All", count: (stats) => stats.total },
  { value: "listened", label: "Listened", count: (stats) => stats.listened },
  { value: "want", label: "Want to listen", count: (stats) => stats.want },
  {
    value: "owned",
    label: collectionStatusLabels.owned,
    count: (stats) => stats.owned,
  },
  {
    value: "wanted",
    label: collectionStatusLabels.wanted,
    count: (stats) => stats.wanted,
  },
  { value: "loved", label: "♥ Loved", count: (stats) => stats.loved },
  { value: "island", label: "🏝 Island", count: (stats) => stats.island },
];

const sortOptions: { value: LibrarySort; label: string }[] = [
  { value: "recent", label: "Recent" },
  { value: "rating", label: "Rating" },
  { value: "artist", label: "Artist" },
  { value: "year", label: "Year" },
];

const activeClasses = "border-accent/60 bg-accent/15 text-cream";
const idleClasses =
  "border-line text-muted hover:border-line/80 hover:text-cream";

function buildHref(
  current: { view: LibraryView; sort: LibrarySort; tag: string | null },
  patch: Partial<{
    view: LibraryView;
    sort: LibrarySort;
    tag: string | null;
  }>,
): string {
  const next = { ...current, ...patch };
  const params = new URLSearchParams();
  if (next.view !== "all") params.set("view", next.view);
  if (next.sort !== "recent") params.set("sort", next.sort);
  if (next.tag) params.set("tag", next.tag);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export function WallFilters({
  view,
  sort,
  tag,
  stats,
  tagCounts,
}: WallFiltersProps) {
  const current = { view, sort, tag };

  return (
    <div className="mt-8 rounded-2xl border border-line bg-surface/40 p-3 sm:p-4">
      <div className="flex flex-wrap gap-2">
        {viewOptions.map((option) => {
          const active = view === option.value;

          return (
            <Link
              key={option.value}
              href={buildHref(current, { view: option.value })}
              aria-current={active ? "page" : undefined}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                active ? activeClasses : idleClasses
              }`}
            >
              {option.label}
              <span
                className={`ml-1.5 text-[10px] ${
                  active ? "text-accent" : "text-muted/60"
                }`}
              >
                {option.count(stats)}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line/70 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
            Sort
          </span>
          {sortOptions.map((option) => {
            const active = sort === option.value;

            return (
              <Link
                key={option.value}
                href={buildHref(current, { sort: option.value })}
                aria-current={active ? "true" : undefined}
                className={`rounded-md px-2 py-1 text-xs transition-colors ${
                  active
                    ? "bg-accent/15 text-accent"
                    : "text-muted hover:text-cream"
                }`}
              >
                {option.label}
              </Link>
            );
          })}
        </div>

        {tagCounts.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
              Tags
            </span>
            {tag ? (
              <Link
                href={buildHref(current, { tag: null })}
                className="rounded-md bg-accent/15 px-2 py-1 text-xs text-accent"
              >
                {tag} ✕
              </Link>
            ) : null}
            {tagCounts.map((tagCount) => {
              if (tagCount.name === tag) return null;

              return (
                <Link
                  key={tagCount.name}
                  href={buildHref(current, { tag: tagCount.name })}
                  className="rounded-md px-2 py-1 text-xs text-muted transition-colors hover:text-cream"
                >
                  {tagCount.name}
                  <span className="ml-1 text-[10px] text-muted/50">
                    {tagCount.count}
                  </span>
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
