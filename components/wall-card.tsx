import Link from "next/link";

import { collectionLabel } from "@/lib/collection";
import { formatUtcDate } from "@/lib/dates";
import type { LibraryAlbum } from "@/lib/library";
import { AlbumCover } from "./album-cover";
import { RatingBadge } from "./rating-badge";

type WallCardProps = {
  album: LibraryAlbum;
  highlight?: "island";
};

export function WallCard({ album, highlight }: WallCardProps) {
  const collection = collectionLabel(album.collectionStatus);
  const added = album.status === "want" ? formatUtcDate(album.createdAt) : null;

  return (
    <article className="group">
      <div
        className={`relative overflow-hidden rounded-xl border bg-surface ${
          highlight === "island" ? "border-island/50" : "border-line"
        }`}
      >
        <Link
          href={`/album/${album.albumId}`}
          aria-label={`${album.title} by ${album.artist}`}
          className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <AlbumCover
            src={album.coverUrl}
            alt={`${album.title} cover`}
            title={album.title}
            sizes="(min-width: 1280px) 210px, (min-width: 1024px) 20vw, (min-width: 768px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.04]"
          />
        </Link>

        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-end p-2">
          <RatingBadge rating={album.rating} />
        </div>

        {album.status === "want" ? (
          <span className="absolute inset-x-2 bottom-2 rounded-md bg-ink/80 px-2 py-1 text-center text-[10px] font-medium tracking-[0.14em] text-muted uppercase backdrop-blur-sm">
            Listen Later
          </span>
        ) : null}
      </div>

      <div className="mt-2.5 min-w-0">
        <Link
          href={`/album/${album.albumId}`}
          className="block truncate text-sm font-medium text-cream transition-colors group-hover:text-accent"
        >
          {album.title}
        </Link>
        <p className="truncate text-xs text-muted">
          {album.artistMbid ? (
            <Link
              href={`/artist/${album.artistMbid}`}
              className="transition-colors hover:text-cream hover:underline"
            >
              {album.artist}
            </Link>
          ) : (
            album.artist
          )}
          {album.year ? ` · ${album.year}` : ""}
        </p>
        {collection ? (
          <p className="mt-1 truncate text-[10px] font-medium tracking-[0.14em] text-accent/80 uppercase">
            {collection}
          </p>
        ) : null}
        {added ? (
          <p className="mt-1 truncate text-[10px] text-muted/80">
            Added {added}
          </p>
        ) : null}
      </div>
    </article>
  );
}
