import Link from "next/link";

import { AlbumCover } from "@/components/album-cover";
import { RatingBadge } from "@/components/rating-badge";
import { collectionLabel } from "@/lib/collection";
import { formatDateOnly } from "@/lib/dates";
import type { LibraryAlbum } from "@/lib/library";
import {
  displayStars,
  formatStars,
  isDesertIsland,
  ratingNumber,
} from "@/lib/rating";

function AlbumRow({ album }: { album: LibraryAlbum }) {
  const collection = collectionLabel(album.collectionStatus);
  const rated = formatDateOnly(album.ratedOn);
  const genres = album.genres.slice(0, 3).join(" · ");

  return (
    <li className="border-b border-line/50 last:border-b-0">
      <div className="group flex gap-3 p-3 transition-colors hover:bg-surface-raised/50 sm:gap-4 sm:p-4">
        <Link
          href={`/album/${album.albumId}`}
          aria-label={`${album.title} by ${album.artist}`}
          className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <AlbumCover
            src={album.coverUrl}
            alt={`${album.title} cover`}
            title={album.title}
            sizes="(min-width: 640px) 80px, 64px"
            className="size-16 rounded-lg border border-line/60 sm:size-20"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link
                href={`/album/${album.albumId}`}
                className="block truncate text-[15px] font-medium text-cream transition-colors group-hover:text-accent"
              >
                {album.title}
              </Link>
              <p className="truncate text-muted">
                {album.artistMbid ? (
                  <Link
                    href={`/artist/${album.artistMbid}`}
                    className="text-sm transition-colors hover:text-cream hover:underline"
                  >
                    {album.artist}
                  </Link>
                ) : (
                  <span className="text-sm">{album.artist}</span>
                )}
                {album.year ? (
                  <span className="text-sm"> · {album.year}</span>
                ) : null}
                {album.primaryType ? (
                  <span className="text-[11px]"> · {album.primaryType}</span>
                ) : null}
              </p>
            </div>

            <div className="shrink-0">
              {album.status === "want" ? (
                <span className="rounded-full border border-line px-2.5 py-1 text-xs font-medium tracking-[0.14em] text-muted uppercase">
                  Listen Later
                </span>
              ) : (
                <RatingBadge rating={album.rating} size="large" />
              )}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
            {collection ? (
              <span className="font-medium tracking-[0.12em] text-accent/80 uppercase">
                {collection}
              </span>
            ) : null}
            {rated ? <span>Rated {rated}</span> : null}
            {genres ? (
              <span className="max-w-full truncate text-muted/80">
                {genres}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

type RatingGroup = {
  rating: string | null;
  albums: LibraryAlbum[];
};

function groupAlbumsByRating(albums: LibraryAlbum[]): RatingGroup[] {
  const groups = new Map<string, RatingGroup>();

  for (const album of albums) {
    const key = album.rating ?? "";
    const existing = groups.get(key);
    if (existing) existing.albums.push(album);
    else groups.set(key, { rating: album.rating, albums: [album] });
  }

  return [...groups.values()];
}

function GroupHeader({ group }: { group: RatingGroup }) {
  const value = ratingNumber(group.rating);
  const count = `${group.albums.length} album${
    group.albums.length === 1 ? "" : "s"
  }`;

  if (isDesertIsland(group.rating)) {
    return (
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-island/30 px-4 py-3">
        <h3 className="rounded-full border border-island/40 bg-island/10 px-3 py-1 text-xs text-island">
          🏝 Desert Island Disk
        </h3>
        <span className="text-[10px] tracking-[0.14em] text-muted/60 uppercase">
          {count}
        </span>
      </header>
    );
  }

  if (value !== null && value >= 6) {
    return (
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-love/30 px-4 py-3">
        <h3 className="rounded-full border border-love/40 bg-love/10 px-3 py-1 text-xs text-love">
          ♥ Loved
        </h3>
        <span className="text-[10px] tracking-[0.14em] text-muted/60 uppercase">
          {count}
        </span>
      </header>
    );
  }

  if (value !== null) {
    return (
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3">
        <h3
          className="text-sm tracking-tight text-accent"
          aria-label={`${value} star${value === 1 ? "" : "s"}`}
        >
          {formatStars(displayStars(group.rating))}
        </h3>
        <span className="text-[10px] tracking-[0.14em] text-muted/60 uppercase">
          {count}
        </span>
      </header>
    );
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3">
      <h3 className="text-[11px] font-medium tracking-[0.14em] text-muted uppercase">
        {group.albums.every((album) => album.status === "want")
          ? "Listen Later"
          : "Not rated"}
      </h3>
      <span className="text-[10px] tracking-[0.14em] text-muted/60 uppercase">
        {count}
      </span>
    </header>
  );
}

function groupTone(group: RatingGroup): string {
  if (isDesertIsland(group.rating)) {
    return "border-island/40 bg-island/5";
  }
  if ((ratingNumber(group.rating) ?? 0) >= 6) {
    return "border-love/40 bg-love/5";
  }
  return "border-line bg-surface/40";
}

export function WallList({
  albums,
  groupByRating = false,
}: {
  albums: LibraryAlbum[];
  groupByRating?: boolean;
}) {
  if (!groupByRating) {
    return (
      <ul className="mt-7 overflow-hidden rounded-2xl border border-line bg-surface/40">
        {albums.map((album) => (
          <AlbumRow key={album.albumId} album={album} />
        ))}
      </ul>
    );
  }

  const groups = groupAlbumsByRating(albums);

  return (
    <div className="mt-7 space-y-4">
      {groups.map((group) => (
        <section
          key={group.rating ?? "unrated"}
          className={`overflow-hidden rounded-2xl border ${groupTone(group)}`}
        >
          <GroupHeader group={group} />
          <ul>
            {group.albums.map((album) => (
              <AlbumRow key={album.albumId} album={album} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
