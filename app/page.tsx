import Link from "next/link";

const placeholderTiles = [
  "from-amber-500/25 to-rose-900/20",
  "from-sky-500/20 to-indigo-900/20",
  "from-emerald-500/20 to-teal-900/20",
  "from-fuchsia-500/20 to-purple-900/20",
  "from-orange-500/20 to-red-900/20",
  "from-cyan-500/20 to-blue-900/20",
  "from-lime-500/15 to-emerald-900/20",
  "from-pink-500/20 to-rose-900/20",
  "from-violet-500/20 to-indigo-900/20",
  "from-yellow-500/20 to-amber-900/20",
];

export default function Home() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-6 sm:px-10">
      <header className="flex items-center justify-between py-8">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="size-2.5 rounded-[2px] bg-accent shadow-[0_0_18px_rgba(240,163,60,0.55)]"
          />
          <span className="text-sm font-semibold tracking-[0.28em] uppercase">
            CrateMaster
          </span>
        </div>
        <nav className="flex items-center gap-5">
          <Link
            href="/search"
            className="text-xs font-medium tracking-[0.16em] text-cream uppercase underline-offset-4 transition-colors hover:text-accent hover:underline"
          >
            Search
          </Link>
          <span className="hidden text-xs tracking-[0.18em] text-muted uppercase sm:inline">
            v0.1
          </span>
        </nav>
      </header>

      <main className="flex flex-1 flex-col gap-20 pb-24">
        <section className="max-w-3xl pt-10 sm:pt-16">
          <p className="mb-5 text-xs font-medium tracking-[0.22em] text-accent uppercase">
            A Letterboxd for music
          </p>
          <h1 className="font-display text-5xl leading-[1.05] tracking-tight text-balance sm:text-6xl md:text-7xl">
            Every record you love,
            <br />
            <span className="text-muted">on one wall.</span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Log the albums you have listened to, rate them from half a star to
            desert island disc, and watch your collection become a wall.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-2 text-xs text-muted">
            {[
              "0.5 – 5 stars",
              "Heart",
              "Desert island",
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

        <section aria-labelledby="wall-heading">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2
                id="wall-heading"
                className="text-sm font-semibold tracking-[0.22em] uppercase"
              >
                The wall
              </h2>
              <p className="mt-1 text-sm text-muted">
                0 albums logged · 0 rated
              </p>
            </div>
            <span className="hidden rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-muted sm:inline-block">
              Sorting &amp; filters coming soon
            </span>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/40 p-3 sm:p-4">
            <div
              aria-hidden
              className="grid grid-cols-3 gap-3 opacity-45 sm:grid-cols-5"
            >
              {placeholderTiles.map((tile, index) => (
                <div
                  key={index}
                  className={`aspect-square rounded-lg border border-white/5 bg-gradient-to-br ${tile}`}
                />
              ))}
            </div>

            <div className="absolute inset-0 flex items-center justify-center bg-ink/55 backdrop-blur-[2px]">
              <div className="mx-4 max-w-sm rounded-xl border border-line bg-ink/90 p-6 text-center shadow-2xl">
                <p className="font-display text-2xl">Nothing on the wall yet</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Album search is live. Logging, ratings and your wall arrive in
                  the next milestone.
                </p>
                <Link
                  href="/search"
                  className="mt-5 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90"
                >
                  Search albums
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="flex flex-col gap-2 border-t border-line py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <span>CrateMaster · self-hosted, manual-first, no trackers.</span>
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
