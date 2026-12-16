import Link from "next/link";

import { collectionLabel } from "@/lib/collection";
import { formatDateOnly } from "@/lib/dates";
import type { LibraryAlbum } from "@/lib/library";
import { displayStars, formatStars, isDesertIsland, isLoved } from "@/lib/rating";

export function WallTable({ albums }: { albums: LibraryAlbum[] }) {
  return (
    <div className="mt-7 overflow-x-auto rounded-2xl border border-line bg-surface/40">
      <table className="w-full min-w-[760px] text-left text-sm">
        <caption className="sr-only">
          Albums in My TrackRecord with artist, rating, genre, date listened and
          vinyl collection status.
        </caption>
        <thead>
          <tr className="border-b border-line/70 text-[10px] tracking-[0.14em] text-muted/70 uppercase">
            <th scope="col" className="px-4 py-3 font-medium">
              Album
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Artist
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Rating
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Genre
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Date Listened
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Vinyl Collection
            </th>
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
            const listened = formatDateOnly(album.listenedOn);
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
                <td className="max-w-[14rem] px-4 py-3 text-muted">
                  <span className="block overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_78%,transparent)]">
                    {genres || "—"}
                  </span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-muted">
                  {listened ?? "—"}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-muted">
                  {collection ?? "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
