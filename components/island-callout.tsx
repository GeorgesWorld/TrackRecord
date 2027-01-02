import type { LibraryAlbum } from "@/lib/library";

import { WallCard } from "./wall-card";

export function IslandCallout({
  albums,
  fullWidth = false,
}: {
  albums: LibraryAlbum[];
  fullWidth?: boolean;
}) {
  if (albums.length === 0) return null;

  return (
    <section
      aria-labelledby="island-heading"
      className="mt-7 rounded-2xl border border-island/40 bg-island/[0.06] p-4 shadow-[0_0_40px_-20px_var(--island)] sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="island-heading"
          className="flex items-center gap-2 text-sm font-semibold tracking-[0.22em] text-island uppercase"
        >
          <span aria-hidden>🏝</span>
          Desert Island Disks
        </h2>
        <span className="text-xs text-island/80">
          {albums.length}/5 chosen
        </span>
      </div>

      <div
        className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 ${
          fullWidth ? "-mx-4 sm:-mx-5" : ""
        }`}
      >
        {albums.map((album) => (
          <WallCard key={album.albumId} album={album} highlight="island" />
        ))}
      </div>
    </section>
  );
}
