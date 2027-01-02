import Link from "next/link";

import { APP_VERSION, GITHUB_REPO_URL } from "@/lib/version";

import { IslandCallout } from "@/components/island-callout";
import { SiteHeader } from "@/components/site-header";
import { WallCard } from "@/components/wall-card";
import { WallFilters } from "@/components/wall-filters";
import { WallList } from "@/components/wall-list";
import { WallTable } from "@/components/wall-table";
import { requireUser } from "@/lib/auth/session";
import {
  getLibrary,
  librarySorts,
  libraryViews,
  type LibrarySort,
  type LibraryView,
} from "@/lib/library";
import {
  defaultSortDirections,
  isLibraryLayout,
  isSortDirection,
  type LibraryLayout,
  type LibrarySortDirection,
} from "@/lib/library-options";
import { isDesertIsland } from "@/lib/rating";
import { getSettings, homeViewParams } from "@/lib/settings";

export const dynamic = "force-dynamic";

const placeholderTiles = [
  "from-cream/20 to-cream/5",
  "from-cream/10 to-cream/5",
  "from-cream/15 to-cream/5",
  "from-cream/5 to-cream/15",
  "from-cream/20 to-cream/10",
  "from-cream/5 to-cream/10",
  "from-cream/15 to-cream/10",
  "from-cream/10 to-cream/15",
  "from-cream/20 to-cream/5",
  "from-cream/5 to-cream/20",
];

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
  fallback: LibrarySortDirection,
): LibrarySortDirection {
  return isSortDirection(value) ? value : fallback;
}

function parseLayout(
  value: string | string[] | undefined,
): LibraryLayout {
  return isLibraryLayout(value) ? value : "gallery";
}

type HomeProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const user = await requireUser();
  const settings = await getSettings(user.id);
  const defaults = homeViewParams(settings.homeView);

  const view = parseView(params.view, defaults.view);
  const sort = parseSort(params.sort, defaults.sort);
  const direction = parseDirection(params.dir, defaultSortDirections[sort]);
  const layout = parseLayout(params.layout);
  const rawQuery = typeof params.q === "string" ? params.q.trim() : "";
  const q = rawQuery.slice(0, 100);

  const { albums, stats } = await getLibrary({
    view,
    sort,
    direction,
    q,
  });

  const showIslands =
    layout === "gallery" &&
    sort === "rating" &&
    direction === "desc" &&
    view !== "island";
  const islands = showIslands
    ? albums.filter((album) => isDesertIsland(album.rating))
    : [];
  const remaining = showIslands
    ? albums.filter((album) => !isDesertIsland(album.rating))
    : albums;

  return (
    <div
      className={`mx-auto flex min-h-dvh w-full flex-col px-6 sm:px-10 ${
        settings.homeFullWidth ? "max-w-none" : "max-w-6xl"
      }`}
    >
      <SiteHeader />

      <main className="flex flex-1 flex-col pb-24">
        {stats.total === 0 ? (
          <>
            <section className="max-w-3xl pt-10 sm:pt-16">
              <p className="mb-5 text-xs font-medium tracking-[0.22em] text-accent uppercase">
                Your music journal
              </p>
              <h1 className="font-display text-5xl leading-[1.05] tracking-tight text-balance sm:text-6xl md:text-7xl">
                Every record you love,
                <br />
                <span className="text-muted">in one journal.</span>
              </h1>
              <p className="mt-7 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Track the albums you have listened to, rate them from half a
                star to Desert Island Disk, and keep your vinyl collection
                close.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-2 text-xs text-muted">
                {[
                  "0.5 – 5 stars",
                  "Loved",
                  "Desert Island Disks",
                  "Favourite tracks",
                  "Manual-first metadata",
                ].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-line bg-surface/70 px-3 py-1.5"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </section>

            <section aria-labelledby="wall-heading" className="mt-20">
              <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                  <h2
                    id="wall-heading"
                    className="text-sm font-semibold tracking-[0.22em] uppercase"
                  >
                    My TrackRecord
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    0 albums tracked · 0 rated
                  </p>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/40 p-3 sm:p-4">
                <div
                  aria-hidden
                  className="grid grid-cols-3 gap-3 opacity-45 sm:grid-cols-5"
                >
                  {placeholderTiles.map((tile, index) => (
                    <div
                      key={index}
                      className={`aspect-square rounded-lg border border-line/60 bg-gradient-to-br ${tile}`}
                    />
                  ))}
                </div>

                <div className="absolute inset-0 flex items-center justify-center bg-ink/55 backdrop-blur-[2px]">
                  <div className="mx-4 max-w-sm rounded-xl border border-line bg-surface p-6 text-center shadow-2xl">
                    <p className="font-display text-2xl">
                      Nothing tracked yet
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      Search for an album to track your first listen, rate it
                      and start your journal.
                    </p>
                    <Link
                      href="/search"
                      className="mt-5 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90"
                    >
                      Track a Record
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : (
          <section aria-labelledby="wall-heading" className="pt-6 sm:pt-10">
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div>
                <h1
                  id="wall-heading"
                  className="font-display text-4xl leading-tight tracking-tight sm:text-5xl"
                >
                  My TrackRecord
                </h1>
                <p className="mt-3 text-sm text-muted">
                  {stats.total} album{stats.total === 1 ? "" : "s"} ·{" "}
                  {stats.rated} rated · {stats.island}/5 Desert Island Disks
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/search"
                  className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90"
                >
                  Track a Record
                </Link>
              </div>
            </div>

            <WallFilters
              view={view}
              sort={sort}
              direction={direction}
              layout={layout}
              q={q}
              defaultView={defaults.view}
              defaultSort={defaults.sort}
              stats={stats}
            />

            {q ? (
              <p className="mt-4 text-xs text-muted">
                {albums.length} result{albums.length === 1 ? "" : "s"} for “
                {q}”
              </p>
            ) : null}

            {layout === "gallery" ? (
              <>
                {islands.length > 0 ? (
                  <div
                    className={
                      settings.homeFullWidth
                        ? "w-full"
                        : "mx-auto w-full max-w-6xl"
                    }
                  >
                    <IslandCallout
                      albums={islands}
                      fullWidth={settings.homeFullWidth}
                    />
                  </div>
                ) : null}

                {remaining.length > 0 ? (
                  <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {remaining.map((album) => (
                      <WallCard key={album.albumId} album={album} />
                    ))}
                  </div>
                ) : null}
              </>
            ) : albums.length > 0 ? (
              layout === "list" ? (
                <WallList
                  albums={albums}
                  groupByRating={sort === "rating"}
                />
              ) : (
                <WallTable albums={albums} />
              )
            ) : null}

            {albums.length === 0 ? (
              <div className="mt-7 rounded-2xl border border-line bg-surface/40 px-6 py-16 text-center">
                <p className="font-display text-xl">
                  {q ? "No matching albums" : "No albums in this view"}
                </p>
                <p className="mt-2 text-sm text-muted">
                  {q
                    ? `Nothing matches “${q}”. Try the artist name or a different filter.`
                    : "Try a different filter."}
                </p>
                <Link
                  href={`/?view=all${
                    layout === "gallery" ? "" : `&layout=${layout}`
                  }`}
                  className="mt-5 inline-block rounded-md border border-line px-4 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent"
                >
                  Show everything
                </Link>
              </div>
            ) : null}
          </section>
        )}
      </main>

      <footer className="flex flex-col gap-2 border-t border-line py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          TrackRecord v{APP_VERSION}
        </a>
        <a
          href="/api/health"
          className="underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          System status
        </a>
      </footer>
    </div>
  );
}
