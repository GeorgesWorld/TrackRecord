import Link from "next/link";

import { collectionLabel } from "@/lib/collection";
import type { LibraryAlbum } from "@/lib/library";
import { AlbumCover } from "./album-cover";
import { RatingBadge } from "./rating-badge";

export function WallCard({ album }: { album: LibraryAlbum }) {
  const collection = collectionLabel(album.collectionStatus);

  return (
    <Link href={`/album/${album.albumId}`} className="group block">
      <div className="relative overflow-hidden rounded-xl border border-line bg-surface">
        <AlbumCover
          src={album.coverUrl}
          alt={`${album.title} cover`}
          title={album.title}
          className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.04]"
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-end p-2">
          <RatingBadge rating={album.rating} />
        </div>

        {album.status === "want" ? (
          <span className="absolute inset-x-2 bottom-2 rounded-md bg-ink/80 px-2 py-1 text-center text-[10px] font-medium tracking-[0.14em] text-muted uppercase backdrop-blur-sm">
            Want to listen
          </span>
        ) : null}
      </div>

      <div className="mt-2.5 min-w-0">
        <p className="truncate text-sm font-medium text-cream transition-colors group-hover:text-accent">
          {album.title}
        </p>
        <p className="truncate text-xs text-muted">
          {album.artist}
          {album.year ? ` · ${album.year}` : ""}
        </p>
        {collection ? (
          <p className="mt-1 truncate text-[10px] font-medium tracking-[0.14em] text-accent/80 uppercase">
            {collection}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
