import { and, asc, eq, inArray } from "drizzle-orm";

import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  albums,
  collectionItems,
  entries,
  entryTags,
  tags,
} from "@/lib/db/schema";

export const dynamic = "force-dynamic";

const HEADER = [
  "mbid",
  "title",
  "artist",
  "year",
  "genres",
  "rating",
  "status",
  "rated_on",
  "date_added",
  "collection",
  "review",
  "tags",
  "favourite_tracks",
] as const;

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function favouriteTitles(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((track) =>
      typeof track === "object" &&
      track !== null &&
      "title" in track &&
      typeof (track as { title: unknown }).title === "string"
        ? (track as { title: string }).title
        : null,
    )
    .filter((title): title is string => Boolean(title));
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const rows = await db
    .select({
      entryId: entries.id,
      mbid: albums.mbid,
      title: albums.title,
      artist: albums.artist,
      year: albums.year,
      genres: albums.genres,
      rating: entries.rating,
      status: entries.status,
      ratedOn: entries.ratedOn,
      createdAt: entries.createdAt,
      review: entries.review,
      favouriteTracks: entries.favouriteTracks,
      collection: collectionItems.status,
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
    .where(eq(entries.userId, user.id))
    .orderBy(asc(albums.artist), asc(albums.title));

  const entryIds = rows.map((row) => row.entryId);
  const tagRows =
    entryIds.length > 0
      ? await db
          .select({ entryId: entryTags.entryId, name: tags.name })
          .from(entryTags)
          .innerJoin(tags, eq(entryTags.tagId, tags.id))
          .where(
            and(
              eq(tags.userId, user.id),
              inArray(entryTags.entryId, entryIds),
            ),
          )
          .orderBy(asc(tags.name))
      : [];

  const tagsByEntry = new Map<string, string[]>();
  for (const row of tagRows) {
    const list = tagsByEntry.get(row.entryId) ?? [];
    list.push(row.name);
    tagsByEntry.set(row.entryId, list);
  }

  const lines = [HEADER.join(",")];

  for (const row of rows) {
    lines.push(
      [
        row.mbid,
        row.title,
        row.artist,
        row.year ?? "",
        (row.genres ?? []).join("|"),
        row.rating ?? "",
        row.status,
        row.ratedOn ?? "",
        row.createdAt.toISOString().slice(0, 10),
        row.collection ?? "",
        row.review ?? "",
        (tagsByEntry.get(row.entryId) ?? []).join("|"),
        favouriteTitles(row.favouriteTracks).join("|"),
      ]
        .map(csvCell)
        .join(","),
    );
  }

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="trackrecord-export.csv"',
      "Cache-Control": "no-store",
    },
  });
}
