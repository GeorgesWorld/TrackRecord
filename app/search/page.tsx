import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "@/components/site-header";

import SearchClient from "./search-client";

export const metadata: Metadata = {
  title: "Search albums",
};

export default function SearchPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 sm:px-10">
      <SiteHeader>
        <Link
          href="/"
          className="text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          ← Back to the wall
        </Link>
      </SiteHeader>

      <main className="flex-1 pb-24">
        <p className="mb-4 text-xs font-medium tracking-[0.22em] text-accent uppercase">
          Add to your crate
        </p>
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">
          Search MusicBrainz
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Find the release group that matches the album you listened to. Lookup
          is rate-limited to one request per second and results are cached for a
          few minutes.
        </p>

        <SearchClient />
      </main>
    </div>
  );
}
