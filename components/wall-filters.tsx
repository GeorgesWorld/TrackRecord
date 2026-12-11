"use client";

import Link from "next/link";
import { useState } from "react";

import { collectionStatusLabels } from "@/lib/collection";
import type {
  LibrarySort,
  LibraryStats,
  LibraryTag,
  LibraryView,
} from "@/lib/library";
import {
  defaultSortDirections,
  libraryLayouts,
  type LibraryLayout,
  type LibrarySortDirection,
} from "@/lib/library-options";

type WallFiltersProps = {
  view: LibraryView;
  sort: LibrarySort;
  direction: LibrarySortDirection;
  layout: LibraryLayout;
  tag: string | null;
  q: string;
  defaultView: LibraryView;
  defaultSort: LibrarySort;
  stats: LibraryStats;
  tagCounts: LibraryTag[];
};

type ViewPreset = {
  id: string;
  label: string;
  view: LibraryView;
  sort?: LibrarySort;
  count: (stats: LibraryStats) => number;
};

const viewPresets: ViewPreset[] = [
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

const sortOptions: { value: LibrarySort; label: string }[] = [
  { value: "rating", label: "Rating" },
  { value: "artist", label: "Artist" },
  { value: "year", label: "Year" },
  { value: "rated", label: "Date Rated" },
  { value: "added", label: "Date Added" },
  { value: "updated", label: "Date Updated" },
];

const viewLabels: Record<LibraryView, string> = {
  all: "All",
  listened: "Listened",
  want: "Listen Later",
  loved: "♥ Loved",
  island: "🏝 Desert Island Disk",
  owned: collectionStatusLabels.owned,
  wanted: collectionStatusLabels.wanted,
};

const activeClasses = "border-accent/60 bg-accent/15 text-cream";
const idleClasses =
  "border-line text-muted hover:border-line/80 hover:text-cream";

type FilterState = {
  view: LibraryView;
  sort: LibrarySort;
  direction: LibrarySortDirection;
  layout: LibraryLayout;
  tag: string | null;
  q: string;
};

function buildHref(
  current: FilterState,
  patch: Partial<FilterState>,
  defaults: { view: LibraryView; sort: LibrarySort },
): string {
  const next = { ...current, ...patch };
  const params = new URLSearchParams();

  if (next.view !== defaults.view) params.set("view", next.view);
  if (next.sort !== defaults.sort) params.set("sort", next.sort);
  if (next.direction !== defaultSortDirections[next.sort]) {
    params.set("dir", next.direction);
  }
  if (next.layout !== "gallery") params.set("layout", next.layout);
  if (next.tag) params.set("tag", next.tag);
  if (next.q) params.set("q", next.q);

  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export function WallFilters({
  view,
  sort,
  direction,
  layout,
  tag,
  q,
  defaultView,
  defaultSort,
  stats,
  tagCounts,
}: WallFiltersProps) {
  const [open, setOpen] = useState(false);
  const current = { view, sort, direction, layout, tag, q };
  const defaults = { view: defaultView, sort: defaultSort };
  const activePreset = viewPresets.find(
    (preset) => view === preset.view && (!preset.sort || sort === preset.sort),
  );
  const filterLabel = activePreset?.label ?? viewLabels[view];
  const sortLabel =
    sortOptions.find((option) => option.value === sort)?.label ?? sort;
  const directionArrow = direction === "asc" ? "↑" : "↓";

  return (
    <div className="mt-8 rounded-2xl border border-line bg-surface/40 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          <span className="text-muted/60">Filter:</span>{" "}
          <span className="text-cream">{filterLabel}</span>
          <span className="mx-1.5 text-muted/40">•</span>
          <span className="text-muted/60">Sort by:</span>{" "}
          <span className="text-cream">
            {sortLabel} {directionArrow}
          </span>
          {tag ? (
            <>
              <span className="mx-1.5 text-muted/40">•</span>
              <span className="text-accent">#{tag}</span>
            </>
          ) : null}
        </p>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="wall-filter-menu"
          className="flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-cream"
        >
          {open ? "Hide filters" : "Filters"}
          <span aria-hidden className="text-[10px]">
            {open ? "▴" : "▾"}
          </span>
        </button>
      </div>

      {open ? (
        <div
          id="wall-filter-menu"
          className="mt-3 space-y-3 border-t border-line/70 pt-3"
        >
          <form action="/" method="get" role="search" className="flex gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search your TrackRecord by album or artist"
              aria-label="Search your TrackRecord by album or artist"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
            />
            {view !== defaultView ? (
              <input type="hidden" name="view" value={view} />
            ) : null}
            {sort !== defaultSort ? (
              <input type="hidden" name="sort" value={sort} />
            ) : null}
            {direction !== defaultSortDirections[sort] ? (
              <input type="hidden" name="dir" value={direction} />
            ) : null}
            {layout !== "gallery" ? (
              <input type="hidden" name="layout" value={layout} />
            ) : null}
            {tag ? <input type="hidden" name="tag" value={tag} /> : null}
            <button
              type="submit"
              className="rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent"
            >
              Search
            </button>
            {q ? (
              <Link
                href={buildHref(current, { q: "" }, defaults)}
                className="self-center rounded-md px-2 py-2 text-xs text-muted transition-colors hover:text-cream"
              >
                Clear
              </Link>
            ) : null}
          </form>

          <div className="flex flex-wrap gap-2 border-t border-line/70 pt-3">
            {viewPresets.map((preset) => {
              const active =
                view === preset.view &&
                (!preset.sort || sort === preset.sort);

              return (
                <Link
                  key={preset.id}
                  href={buildHref(
                    current,
                    {
                      view: preset.view,
                      sort: preset.sort ?? sort,
                    },
                    defaults,
                  )}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active ? activeClasses : idleClasses
                  }`}
                >
                  {preset.label}
                  <span
                    className={`ml-1.5 text-[10px] ${
                      active ? "text-accent" : "text-muted/60"
                    }`}
                  >
                    {preset.count(stats)}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line/70 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
                Sort
              </span>
              {sortOptions.map((option) => {
                const active = sort === option.value;

                return (
                  <Link
                    key={option.value}
                    href={buildHref(current, { sort: option.value }, defaults)}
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

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
                Direction
              </span>
              {(["asc", "desc"] as const).map((option) => {
                const active = direction === option;

                return (
                  <Link
                    key={option}
                    href={buildHref(current, { direction: option }, defaults)}
                    aria-current={active ? "true" : undefined}
                    className={`rounded-md px-2 py-1 text-xs transition-colors ${
                      active
                        ? "bg-accent/15 text-accent"
                        : "text-muted hover:text-cream"
                    }`}
                  >
                    {option === "asc" ? "↑ Asc" : "↓ Desc"}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-3">
            <span className="mr-1 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
              View
            </span>
            {libraryLayouts.map((option) => {
              const active = layout === option;

              return (
                <Link
                  key={option}
                  href={buildHref(current, { layout: option }, defaults)}
                  aria-current={active ? "true" : undefined}
                  className={`rounded-md px-2 py-1 text-xs transition-colors ${
                    active
                      ? "bg-accent/15 text-accent"
                      : "text-muted hover:text-cream"
                  }`}
                >
                  {option.charAt(0).toUpperCase() + option.slice(1)}
                </Link>
              );
            })}
          </div>

          {tagCounts.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-3">
              <span className="mr-1 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
                Tags
              </span>
              {tag ? (
                <Link
                  href={buildHref(current, { tag: null }, defaults)}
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
                    href={buildHref(
                      current,
                      { tag: tagCount.name },
                      defaults,
                    )}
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
      ) : null}
    </div>
  );
}
