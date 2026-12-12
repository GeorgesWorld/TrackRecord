import type { Metadata } from "next";

import { RecordWall } from "@/components/record-wall/record-wall";
import {
  getLibrary,
  librarySorts,
  libraryViews,
  type LibrarySort,
  type LibraryView,
} from "@/lib/library";
import {
  defaultSortDirections,
  isSortDirection,
  type LibrarySortDirection,
} from "@/lib/library-options";
import { wallDefaults } from "@/lib/library-presets";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Record Wall",
};

function parseView(
  value: string | string[] | undefined,
  fallback: LibraryView,
): LibraryView {
  return typeof value === "string" &&
    (libraryViews as readonly string[]).includes(value)
    ? (value as LibraryView)
    : fallback;
}

function parseSort(
  value: string | string[] | undefined,
  fallback: LibrarySort,
): LibrarySort {
  return typeof value === "string" &&
    (librarySorts as readonly string[]).includes(value)
    ? (value as LibrarySort)
    : fallback;
}

function parseDirection(
  value: string | string[] | undefined,
  sort: LibrarySort,
): LibrarySortDirection {
  return isSortDirection(value) ? value : defaultSortDirections[sort];
}

type WallPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function WallPage({ searchParams }: WallPageProps) {
  const params = await searchParams;
  const view = parseView(params.view, wallDefaults.view);
  const sort = parseSort(params.sort, wallDefaults.sort);
  const direction = parseDirection(params.dir, sort);

  // The wall filters and sorts in the browser so changing a view never
  // interrupts panning or reloads the grid.
  const { albums, stats } = await getLibrary({
    view: "all",
    sort: "az",
    direction: "asc",
    includeTags: false,
  });

  return (
    <RecordWall
      albums={albums}
      stats={stats}
      initialView={view}
      initialSort={sort}
      initialDirection={direction}
    />
  );
}
