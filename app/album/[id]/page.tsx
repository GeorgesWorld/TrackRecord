import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";

import { AlbumCover } from "@/components/album-cover";
import EntryForm from "@/components/entry-form";
import { GenreEditor } from "@/components/genre-editor";
import { RefreshMetadataButton } from "@/components/refresh-metadata-button";
import { TracklistPanel } from "@/components/tracklist-panel";
import { collectionLabel } from "@/lib/collection";
import { getDb } from "@/lib/db/client";
import {
  albums,
  collectionItems,
  entries,
  entryTags,
  tags,
} from "@/lib/db/schema";
import type { Track } from "@/lib/musicbrainz/types";
import { displayStars, formatStars, isDesertIsland, isLoved } from "@/lib/rating";
import { getDefaultUser } from "@/lib/users";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AlbumPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: AlbumPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return { title: "Album not found" };

  try {
    const album = await getDb().query.albums.findFirst({
      where: eq(albums.id, id),
    });
    return album
      ? { title: `${album.title} — ${album.artist}` }
      : { title: "Album not found" };
  } catch {
    return { title: "Album" };
  }
}

export default async function AlbumPage({ params }: AlbumPageProps) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const db = getDb();
  const album = await db.query.albums.findFirst({
    where: eq(albums.id, id),
  });
  if (!album) notFound();

  const user = await getDefaultUser();

  const entry = await db.query.entries.findFirst({
    where: and(eq(entries.userId, user.id), eq(entries.albumId, id)),
  });

  const collectionItem = await db.query.collectionItems.findFirst({
    where: and(
      eq(collectionItems.userId, user.id),
      eq(collectionItems.albumId, id),
    ),
  });

  const tagRows = entry
    ? await db
        .select({ name: tags.name })
        .from(entryTags)
        .innerJoin(tags, eq(entryTags.tagId, tags.id))
        .where(eq(entryTags.entryId, entry.id))
    : [];

  const [islandCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(entries)
    .where(and(eq(entries.userId, user.id), eq(entries.rating, "7.0")));

  const favouriteTracks = Array.isArray(entry?.favouriteTracks)
    ? (entry.favouriteTracks as { title: string; position: number | null }[])
    : [];

  const tracklist = Array.isArray(album.tracklist)
    ? (album.tracklist as Track[])
    : [];

  const collectionBadge = collectionLabel(collectionItem?.status);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col px-6 sm:px-10">
      <header className="flex items-center justify-between py-8">
        <Link href="/" className="flex items-center gap-3">
          <span
            aria-hidden
            className="size-2.5 rounded-[2px] bg-accent shadow-[0_0_18px_rgba(240,163,60,0.55)]"
          />
          <span className="text-sm font-semibold tracking-[0.28em] uppercase">
            TrackRecord
          </span>
        </Link>
        <div className="flex items-center gap-5 text-xs">
          <Link
            href="/search"
            className="text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
          >
            Search
          </Link>
          <Link
            href="/"
            className="text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
          >
            ← Back to the wall
          </Link>
        </div>
      </header>

      <main className="flex-1 pb-24">
        <div className="grid gap-6 sm:grid-cols-[200px_1fr] sm:items-start sm:gap-8">
          <AlbumCover
            src={album.coverUrl}
            alt={`${album.title} cover`}
            title={album.title}
            className="aspect-square w-full rounded-xl border border-line"
          />

          <div className="min-w-0">
            <p className="text-xs font-medium tracking-[0.22em] text-accent uppercase">
              {[album.primaryType ?? "Album", album.year]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <h1 className="mt-2 font-display text-3xl leading-tight tracking-tight sm:text-4xl">
              {album.title}
            </h1>
            <p className="mt-1 text-base text-muted">{album.artist}</p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {collectionBadge ? (
                <span className="rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs text-accent">
                  {collectionBadge}
                </span>
              ) : null}
              {entry?.rating ? (
                <span className="rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs tracking-tight text-accent">
                  {formatStars(displayStars(entry.rating))}
                </span>
              ) : null}
              {isLoved(entry?.rating) ? (
                <span className="rounded-full border border-rose-400/40 bg-rose-400/10 px-3 py-1 text-xs text-rose-300">
                  ♥ Loved
                </span>
              ) : null}
              {isDesertIsland(entry?.rating) ? (
                <span className="rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs text-accent">
                  🏝 Desert island disc
                </span>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-4">
              <a
                href={`https://musicbrainz.org/release-group/${album.mbid}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
              >
                View on MusicBrainz ↗
              </a>
              <RefreshMetadataButton albumId={album.id} />
            </div>
          </div>
        </div>

        <div className="mt-8 grid items-start gap-5 lg:grid-cols-2">
          <GenreEditor albumId={album.id} initialGenres={album.genres} />
          <TracklistPanel
            albumId={album.id}
            tracklist={tracklist}
            fetchedAt={album.tracklistFetchedAt?.toISOString() ?? null}
          />
        </div>

        <div className="mt-5">
          <EntryForm
            albumId={album.id}
            entry={
              entry
                ? {
                    id: entry.id,
                    status: entry.status,
                    rating: entry.rating,
                    review: entry.review,
                    listenedOn: entry.listenedOn,
                    favouriteTracks,
                    tags: tagRows.map((tag) => tag.name),
                  }
                : null
            }
            collectionStatus={
              collectionItem?.status === "owned" ||
              collectionItem?.status === "wanted"
                ? collectionItem.status
                : null
            }
            desertIslandCount={islandCount?.value ?? 0}
            trackSuggestions={tracklist.map((track) => track.title)}
          />
        </div>
      </main>
    </div>
  );
}
