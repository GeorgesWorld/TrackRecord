"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";

import { collectionLabel } from "@/lib/collection";
import {
  formatDateOnly,
  formatDateTime,
  formatUtcDate,
} from "@/lib/dates";
import type { LibraryAlbum } from "@/lib/library";
import { displayStars, formatStars, isDesertIsland, isLoved } from "@/lib/rating";

type TableColumn =
  | "artist"
  | "genre"
  | "collection"
  | "rated"
  | "added"
  | "updated";

const COLUMN_STORAGE_KEY = "trackrecord.table.columns.v1";
const COLUMN_EVENT = "trackrecord-table-columns";

const toggleableColumns: { id: TableColumn; label: string }[] = [
  { id: "artist", label: "Artist" },
  { id: "genre", label: "Genre" },
  { id: "collection", label: "Vinyl Collection" },
  { id: "rated", label: "Date Rated" },
  { id: "added", label: "Date Added" },
  { id: "updated", label: "Last Updated" },
];

function isTableColumn(value: unknown): value is TableColumn {
  return (
    typeof value === "string" &&
    toggleableColumns.some((column) => column.id === value)
  );
}

function getHiddenSnapshot(): string {
  try {
    return window.localStorage.getItem(COLUMN_STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribeHidden(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLUMN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLUMN_EVENT, onChange);
  };
}

function parseHidden(raw: string): TableColumn[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isTableColumn) : [];
  } catch {
    return [];
  }
}

export function WallTable({ albums }: { albums: LibraryAlbum[] }) {
  const hiddenSnapshot = useSyncExternalStore(
    subscribeHidden,
    getHiddenSnapshot,
    () => "[]",
  );
  const hidden = useMemo(() => parseHidden(hiddenSnapshot), [hiddenSnapshot]);

  function updateHidden(next: TableColumn[]) {
    try {
      window.localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(COLUMN_EVENT));
    } catch {
      // Ignore unavailable storage; the view stays as it is.
    }
  }

  function toggleColumn(column: TableColumn) {
    updateHidden(
      hidden.includes(column)
        ? hidden.filter((value) => value !== column)
        : [...hidden, column],
    );
  }

  const show = (column: TableColumn) => !hidden.includes(column);

  return (
    <div className="mt-7">
      <div className="mb-3 flex justify-end">
        <details className="relative">
          <summary className="cursor-pointer list-none rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors select-none hover:border-accent/50 hover:text-cream [&::-webkit-details-marker]:hidden">
            Columns
            {hidden.length > 0 ? (
              <span className="ml-1.5 text-[10px] text-accent">
                {toggleableColumns.length - hidden.length}/
                {toggleableColumns.length}
              </span>
            ) : null}
          </summary>
          <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-line bg-surface p-3 shadow-2xl shadow-black/30">
            <p className="mb-2 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
              Visible columns
            </p>
            <div className="space-y-1.5">
              {toggleableColumns.map((column) => (
                <label
                  key={column.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs text-cream hover:bg-surface-raised/60"
                >
                  <input
                    type="checkbox"
                    checked={show(column.id)}
                    onChange={() => toggleColumn(column.id)}
                    className="accent-accent"
                  />
                  {column.label}
                </label>
              ))}
            </div>
            <p className="mt-2 border-t border-line/70 pt-2 text-[10px] text-muted">
              Album and Rating are always shown.
            </p>
            {hidden.length > 0 ? (
              <button
                type="button"
                onClick={() => updateHidden([])}
                className="mt-2 text-[11px] text-muted underline-offset-4 hover:text-cream hover:underline"
              >
                Show all columns
              </button>
            ) : null}
          </div>
        </details>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface/40">
        <table className="w-full min-w-[760px] text-left text-sm">
          <caption className="sr-only">
            Albums in My TrackRecord with artist, rating, genre, vinyl
            collection, date rated, date added and last updated.
          </caption>
          <thead>
            <tr className="border-b border-line/70 text-[10px] tracking-[0.14em] text-muted/70 uppercase">
              <th scope="col" className="px-4 py-3 font-medium">
                Album
              </th>
              {show("artist") ? (
                <th scope="col" className="px-4 py-3 font-medium">
                  Artist
                </th>
              ) : null}
              <th scope="col" className="px-4 py-3 font-medium">
                Rating
              </th>
              {show("genre") ? (
                <th scope="col" className="px-4 py-3 font-medium">
                  Genre
                </th>
              ) : null}
              {show("collection") ? (
                <th scope="col" className="px-4 py-3 font-medium">
                  Vinyl Collection
                </th>
              ) : null}
              {show("rated") ? (
                <th scope="col" className="px-4 py-3 font-medium">
                  Date Rated
                </th>
              ) : null}
              {show("added") ? (
                <th scope="col" className="px-4 py-3 font-medium">
                  Date Added
                </th>
              ) : null}
              {show("updated") ? (
                <th scope="col" className="px-4 py-3 font-medium">
                  Last Updated
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/50">
            {albums.map((album) => {
              const rating =
                album.status === "want"
                  ? "Listen Later"
                  : album.rating
                    ? formatStars(displayStars(album.rating))
                    : "—";
              const genres = album.genres.slice(0, 2).join(", ");
              const rated = formatDateOnly(album.ratedOn);
              const added = formatUtcDate(album.createdAt);
              const updated = formatDateTime(album.updatedAt);
              const collection = collectionLabel(album.collectionStatus);
              const loved =
                album.status !== "want" ? isLoved(album.rating) : false;
              const island =
                album.status !== "want" ? isDesertIsland(album.rating) : false;

              return (
                <tr
                  key={album.albumId}
                  className="transition-colors hover:bg-surface-raised/40"
                >
                  <td className="max-w-[18rem] px-4 py-3 font-medium text-cream">
                    <Link
                      href={`/album/${album.albumId}`}
                      className="block truncate transition-colors hover:text-accent"
                    >
                      {album.title}
                    </Link>
                  </td>
                  {show("artist") ? (
                    <td className="max-w-[14rem] px-4 py-3 text-muted">
                      {album.artistMbid ? (
                        <Link
                          href={`/artist/${album.artistMbid}`}
                          className="block truncate transition-colors hover:text-cream hover:underline"
                        >
                          {album.artist}
                        </Link>
                      ) : (
                        <span className="block truncate">{album.artist}</span>
                      )}
                    </td>
                  ) : null}
                  <td className="px-4 py-3 whitespace-nowrap">
                    {album.status === "want" ? (
                      <span className="text-[10px] font-medium tracking-[0.14em] text-muted uppercase">
                        Listen Later
                      </span>
                    ) : (
                      <span className="text-accent">{rating}</span>
                    )}
                    {loved ? (
                      <span className="ml-1 text-love" aria-hidden>
                        ♥
                      </span>
                    ) : null}
                    {island ? (
                      <span className="ml-1 text-island" aria-hidden>
                        🏝
                      </span>
                    ) : null}
                  </td>
                  {show("genre") ? (
                    <td className="max-w-[14rem] px-4 py-3 text-muted">
                      <span className="block overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_78%,transparent)]">
                        {genres || "—"}
                      </span>
                    </td>
                  ) : null}
                  {show("collection") ? (
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {collection ?? "—"}
                    </td>
                  ) : null}
                  {show("rated") ? (
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {rated ?? "—"}
                    </td>
                  ) : null}
                  {show("added") ? (
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {added ?? "—"}
                    </td>
                  ) : null}
                  {show("updated") ? (
                    <td
                      className="px-4 py-3 whitespace-nowrap text-muted"
                      suppressHydrationWarning
                      title={album.updatedAt}
                    >
                      {updated ?? "—"}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
