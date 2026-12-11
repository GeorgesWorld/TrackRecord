import Link from "next/link";

import { AlbumCover } from "@/components/album-cover";
import { RatingBadge } from "@/components/rating-badge";
import { collectionLabel } from "@/lib/collection";
import { formatDateOnly } from "@/lib/dates";
import type { LibraryAlbum } from "@/lib/library";

export function WallList({ albums }: { albums: LibraryAlbum[] }) {
  return (
    <ul className="mt-7 overflow-hidden rounded-2xl border border-line bg-surface/40">
      {albums.map((album) => {
        const collection = collectionLabel(album.collectionStatus);
        const listened = formatDateOnly(album.listenedOn);
        const genres = album.genres.slice(0, 3).join(" · ");

        return (
          <li
            key={album.albumId}
            className="border-b border-line/50 last:border-b-0"
          >
            <Link
              href={`/album/${album.albumId}`}
              className="group flex gap-3 p-3 transition-colors hover:bg-surface-raised/50 sm:gap-4 sm:p-4"
            >
              <AlbumCover
                src={album.coverUrl}
                alt={`${album.title} cover`}
                title={album.title}
                className="size-16 shrink-0 rounded-lg border border-line/60 sm:size-20"
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-cream transition-colors group-hover:text-accent">
                      {album.title}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {album.artist}
                      {album.year ? ` · ${album.year}` : ""}
                      {album.primaryType ? ` · ${album.primaryType}` : ""}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {album.status === "want" ? (
                      <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] text-muted uppercase">
                        Listen Later
                      </span>
                    ) : (
                      <RatingBadge rating={album.rating} />
                    )}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  {collection ? (
                    <span className="font-medium tracking-[0.12em] text-accent/80 uppercase">
                      {collection}
                    </span>
                  ) : null}
                  {listened ? <span>Listened {listened}</span> : null}
                  {genres ? (
                    <span className="max-w-full truncate text-muted/80">
                      {genres}
                    </span>
                  ) : null}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
