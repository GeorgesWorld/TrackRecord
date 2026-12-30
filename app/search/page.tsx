import type { Metadata } from "next";
import Link from "next/link";

import { DiscoveryPanel } from "@/components/discovery-panel";
import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/lib/auth/session";
import { getDiscovery } from "@/lib/discovery";
import { getSettings } from "@/lib/settings";

import SearchClient from "./search-client";

export const metadata: Metadata = {
  title: "Track a Record",
};

export const dynamic = "force-dynamic";

export default async function SearchPage() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  const { discovery, refreshing } = await getDiscovery(user.id);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 sm:px-10">
      <SiteHeader />

      <main className="flex-1 pb-24">
        <Link
          href="/"
          className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          ← Back to your TrackRecord
        </Link>

        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-4 text-xs font-medium tracking-[0.22em] text-accent uppercase">
              Add to your TrackRecord
            </p>
            <h1 className="font-display text-4xl tracking-tight sm:text-5xl">
              Track a Record
            </h1>
          </div>
          <Link
            href="/album/new"
            className="rounded-md border border-line px-4 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent"
          >
            Custom entry
          </Link>
        </div>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Search for an album or artist, or open an artist’s full discography.
          Lookup is rate-limited to one request per second and results are
          cached for a few minutes. Not on MusicBrainz? Use{" "}
          <span className="text-cream">Custom entry</span> to add it manually.
        </p>

        <SearchClient />

        <DiscoveryPanel
          discovery={discovery}
          listenbrainzConfigured={Boolean(settings.listenbrainzUsername)}
          minListens={settings.recommendationMinListens}
          refreshing={refreshing}
        />
      </main>
    </div>
  );
}
