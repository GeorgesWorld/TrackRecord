import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArtistMissingAlbums } from "@/components/artist-missing-albums";
import { SiteHeader } from "@/components/site-header";
import { WallCard } from "@/components/wall-card";
import { getLibrary } from "@/lib/library";

export const dynamic = "force-dynamic";

const MBID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ArtistPageProps = {
  params: Promise<{ mbid: string }>;
};

export async function generateMetadata({
  params,
}: ArtistPageProps): Promise<Metadata> {
  const { mbid } = await params;
  if (!MBID_PATTERN.test(mbid)) return { title: "Artist not found" };

  const { albums } = await getLibrary({
    view: "all",
    sort: "rating",
    artistMbid: mbid,
  });

  return {
    title: albums[0]?.artist ?? "Artist not found",
  };
}

export default async function ArtistPage({ params }: ArtistPageProps) {
  const { mbid } = await params;
  if (!MBID_PATTERN.test(mbid)) notFound();

  const { albums } = await getLibrary({
    view: "all",
    sort: "rating",
    artistMbid: mbid,
  });

  if (albums.length === 0) notFound();

  const artist = albums[0].artist;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-6 sm:px-10">
      <SiteHeader />

      <main className="flex-1 pb-24">
        <Link
          href="/"
          className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          ← Back to your TrackRecord
        </Link>

        <p className="mt-8 text-xs font-medium tracking-[0.22em] text-accent uppercase">
          Artist
        </p>
        <h1 className="mt-2 font-display text-4xl leading-tight tracking-tight sm:text-5xl">
          {artist}
        </h1>
        <p className="mt-3 text-sm text-muted">
          {albums.length} album{albums.length === 1 ? "" : "s"} in your
          TrackRecord
        </p>

        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {albums.map((album) => (
            <WallCard key={album.albumId} album={album} />
          ))}
        </div>

        <ArtistMissingAlbums
          artistMbid={mbid}
          artistName={artist}
          trackedMbids={albums
            .map((album) => album.mbid)
            .filter((mbid): mbid is string => Boolean(mbid))}
        />
      </main>
    </div>
  );
}
