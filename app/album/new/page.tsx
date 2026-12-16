import type { Metadata } from "next";
import Link from "next/link";

import { CustomAlbumForm } from "@/components/custom-album-form";
import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Custom entry",
};

export default async function NewAlbumPage() {
  await requireUser();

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

        <p className="mt-8 text-xs font-medium tracking-[0.22em] text-accent uppercase">
          Add to your TrackRecord
        </p>
        <h1 className="mt-2 font-display text-4xl tracking-tight sm:text-5xl">
          Custom entry
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Add an album that is not on MusicBrainz, or one you would rather
          catalog by hand. Custom entries can have uploaded artwork and are
          included in the same library, wall and exports.
        </p>

        <section className="mt-5 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
          <CustomAlbumForm />
        </section>
      </main>
    </div>
  );
}
