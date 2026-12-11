import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";

import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  albums,
  collectionItems,
  entries,
  entryTags,
  tags,
} from "@/lib/db/schema";
import {
  defaultSortDirections,
  type LibrarySortDirection,
} from "@/lib/library-options";

export const libraryViews = [
  "all",
  "listened",
  "want",
  "loved",
  "island",
  "owned",
  "wanted",
] as const;

export type LibraryView = (typeof libraryViews)[number];

export const librarySorts = [
  "updated",
  "rated",
  "rating",
  "artist",
  "year",
  "added",
] as const;

export type LibrarySort = (typeof librarySorts)[number];

export type LibraryAlbum = {
  entryId: string;
  albumId: string;
  mbid: string;
  title: string;
  artist: string;
  artistMbid: string | null;
  year: number | null;
  primaryType: string | null;
  coverUrl: string | null;
  rating: string | null;
  status: string;
  listenedOn: string | null;
  ratedAt: string | null;
  createdAt: string;
  collectionStatus: string | null;
  genres: string[];
  tags: string[];
};

export type LibraryStats = {
  total: number;
  listened: number;
  want: number;
  rated: number;
  loved: number;
  island: number;
  owned: number;
  wanted: number;
};

export type LibraryTag = {
  name: string;
  count: number;
};

export type Library = {
  albums: LibraryAlbum[];
  stats: LibraryStats;
  tagCounts: LibraryTag[];
};

const emptyStats: LibraryStats = {
  total: 0,
  listened: 0,
  want: 0,
  rated: 0,
  loved: 0,
  island: 0,
  owned: 0,
  wanted: 0,
};

/** Strips LIKE wildcards so a personal search cannot accidentally match everything. */
function normalizeSearch(value: string): string {
  return value.replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

export async function getLibrary(options: {
  view: LibraryView;
  sort: LibrarySort;
  direction?: LibrarySortDirection;
  tag: string | null;
  q?: string;
  artistMbid?: string;
}): Promise<Library> {
  const db = getDb();
  const user = await requireUser();

  const [statsRow] = await db
    .select({
      total: sql<number>`count(*)::int`,
      listened: sql<number>`count(*) filter (where ${entries.status} = 'listened')::int`,
      want: sql<number>`count(*) filter (where ${entries.status} = 'want')::int`,
      rated: sql<number>`count(*) filter (where ${entries.rating} is not null)::int`,
      loved: sql<number>`count(*) filter (where ${entries.rating} >= 6.0)::int`,
      island: sql<number>`count(*) filter (where ${entries.rating} = 7.0)::int`,
    })
    .from(entries)
    .where(eq(entries.userId, user.id));

  const [collectionRow] = await db
    .select({
      owned: sql<number>`count(*) filter (where ${collectionItems.status} = 'owned')::int`,
      wanted: sql<number>`count(*) filter (where ${collectionItems.status} = 'wanted')::int`,
    })
    .from(collectionItems)
    .where(eq(collectionItems.userId, user.id));

  const stats: LibraryStats = statsRow
    ? {
        ...statsRow,
        owned: collectionRow?.owned ?? 0,
        wanted: collectionRow?.wanted ?? 0,
      }
    : emptyStats;

  const tagCounts = await db
    .select({ name: tags.name, count: sql<number>`count(*)::int` })
    .from(tags)
    .innerJoin(entryTags, eq(entryTags.tagId, tags.id))
    .where(eq(tags.userId, user.id))
    .groupBy(tags.name)
    .orderBy(sql`count(*) desc`, asc(tags.name));

  if (stats.total === 0) {
    return { albums: [], stats, tagCounts };
  }

  const conditions = [eq(entries.userId, user.id)];

  switch (options.view) {
    case "listened":
      conditions.push(eq(entries.status, "listened"));
      break;
    case "want":
      conditions.push(eq(entries.status, "want"));
      break;
    case "loved":
      conditions.push(sql`${entries.rating} >= 6.0`);
      break;
    case "island":
      conditions.push(eq(entries.rating, "7.0"));
      break;
    case "owned":
      conditions.push(eq(collectionItems.status, "owned"));
      break;
    case "wanted":
      conditions.push(eq(collectionItems.status, "wanted"));
      break;
    case "all":
      break;
  }

  const search = options.q ? normalizeSearch(options.q) : "";
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(ilike(albums.title, pattern), ilike(albums.artist, pattern))!,
    );
  }

  if (options.artistMbid) {
    conditions.push(eq(albums.artistMbid, options.artistMbid));
  }

  if (options.tag) {
    conditions.push(
      inArray(
        entries.id,
        db
          .select({ entryId: entryTags.entryId })
          .from(entryTags)
          .innerJoin(tags, eq(entryTags.tagId, tags.id))
          .where(and(eq(tags.userId, user.id), eq(tags.name, options.tag))),
      ),
    );
  }

  const direction = options.direction ?? defaultSortDirections[options.sort];
  const ordered = direction === "asc" ? asc : desc;

  const orderBy = {
    updated: [ordered(entries.updatedAt)],
    rated: [
      direction === "asc"
        ? sql`${entries.ratedAt} asc nulls first`
        : sql`${entries.ratedAt} desc nulls last`,
      ordered(entries.createdAt),
    ],
    rating: [
      direction === "asc"
        ? sql`${entries.rating} asc nulls first`
        : sql`${entries.rating} desc nulls last`,
      ordered(entries.updatedAt),
    ],
    artist: [ordered(albums.artist), ordered(albums.title)],
    year: [
      direction === "asc"
        ? sql`${albums.year} asc nulls first`
        : sql`${albums.year} desc nulls last`,
      ordered(albums.artist),
    ],
    added: [ordered(entries.createdAt)],
  }[options.sort];

  const rows = await db
    .select({
      entryId: entries.id,
      albumId: albums.id,
      mbid: albums.mbid,
      title: albums.title,
      artist: albums.artist,
      artistMbid: albums.artistMbid,
      year: albums.year,
      primaryType: albums.primaryType,
      coverUrl: albums.coverUrl,
      rating: entries.rating,
      status: entries.status,
      listenedOn: entries.listenedOn,
      ratedAt: entries.ratedAt,
      createdAt: entries.createdAt,
      collectionStatus: collectionItems.status,
      genres: albums.genres,
    })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .leftJoin(
      collectionItems,
      and(
        eq(collectionItems.userId, entries.userId),
        eq(collectionItems.albumId, entries.albumId),
      ),
    )
    .where(and(...conditions))
    .orderBy(...orderBy);

  const entryIds = rows.map((row) => row.entryId);
  const tagRows =
    entryIds.length > 0
      ? await db
          .select({ entryId: entryTags.entryId, name: tags.name })
          .from(entryTags)
          .innerJoin(tags, eq(entryTags.tagId, tags.id))
          .where(inArray(entryTags.entryId, entryIds))
      : [];

  const tagsByEntry = new Map<string, string[]>();
  for (const row of tagRows) {
    const list = tagsByEntry.get(row.entryId) ?? [];
    list.push(row.name);
    tagsByEntry.set(row.entryId, list);
  }

  const libraryAlbums: LibraryAlbum[] = rows.map((row) => ({
    ...row,
    ratedAt: row.ratedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    tags: tagsByEntry.get(row.entryId) ?? [],
  }));

  return { albums: libraryAlbums, stats, tagCounts };
}
