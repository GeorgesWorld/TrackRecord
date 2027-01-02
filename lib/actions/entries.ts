"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { EntryActionState } from "@/lib/actions/types";
import { scheduleAlbumEnrichment } from "@/lib/albums";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  albums,
  collectionItems,
  entries,
  entryTags,
  tags,
} from "@/lib/db/schema";
import { scheduleLidarrSync } from "@/lib/integrations/lidarr-sync";
import {
  scheduleSubsonicAlbumSync,
  scheduleSubsonicPlaylistSync,
} from "@/lib/integrations/subsonic-sync";
import type { Track } from "@/lib/musicbrainz/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_RATINGS = new Set([
  0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7,
]);

const entrySchema = z.object({
  rating: z.string().default(""),
  review: z.string().max(4000).default(""),
  ratedOn: z
    .string()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/, "Invalid date")
    .default(""),
  favouriteTrack1: z.string().max(200).default(""),
  favouriteTrack2: z.string().max(200).default(""),
  favouriteTrack3: z.string().max(200).default(""),
  tags: z.string().max(500).default(""),
  collection: z.enum(["none", "owned", "wanted"]).default("none"),
});

type ParsedRating = { ok: true; value: string | null } | { ok: false };

function parseRating(raw: string): ParsedRating {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };

  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric) || !ALLOWED_RATINGS.has(numeric)) {
    return { ok: false };
  }
  return { ok: true, value: numeric.toFixed(1) };
}

function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(",")) {
    const name = part.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
    if (result.length >= 10) break;
  }

  return result;
}

function isDesertIslandLimitError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    String((error as { message: unknown }).message).includes(
      "desert island limit",
    )
  );
}

export async function saveEntry(
  albumId: string,
  formData: FormData,
): Promise<EntryActionState> {
  if (!UUID_PATTERN.test(albumId)) {
    return { status: "error", message: "Album not found." };
  }

  const parsed = entrySchema.safeParse(
    Object.fromEntries(formData.entries()) as Record<string, string>,
  );
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please check the form values and try again.",
    };
  }

  const rating = parseRating(parsed.data.rating);
  if (!rating.ok) {
    return { status: "error", message: "That rating is not allowed." };
  }

  // A rating is what makes an album "listened"; without one it stays on the
  // Listen Later list. Deriving both from one value keeps the invariant that
  // listened entries always have a rating.
  const entryStatus = rating.value !== null ? "listened" : "want";

  const db = getDb();
  const user = await requireUser();

  const album = await db.query.albums.findFirst({
    where: eq(albums.id, albumId),
  });
  if (!album) {
    return { status: "error", message: "Album not found." };
  }

  const tracklist = Array.isArray(album.tracklist)
    ? (album.tracklist as Track[])
    : [];
  const positionByTitle = new Map<string, number>();
  for (const track of tracklist) {
    const key = track.title.trim().toLowerCase();
    if (!positionByTitle.has(key)) positionByTitle.set(key, track.position);
  }

  const favouriteTracks = [
    parsed.data.favouriteTrack1,
    parsed.data.favouriteTrack2,
    parsed.data.favouriteTrack3,
  ]
    .map((title) => title.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((title) => ({
      title,
      position: positionByTitle.get(title.toLowerCase()) ?? null,
    }));

  const tagNames = parseTags(parsed.data.tags);

  const existing = await db.query.entries.findFirst({
    where: and(eq(entries.userId, user.id), eq(entries.albumId, albumId)),
  });

  const ratedOn =
    rating.value === null
      ? null
      : parsed.data.ratedOn || existing?.ratedOn || null;

  if (rating.value !== null && !ratedOn) {
    return {
      status: "error",
      message: "Choose the date you rated this album.",
    };
  }

  try {
    await db.transaction(async (tx) => {
      const [entry] = await tx
        .insert(entries)
        .values({
          userId: user.id,
          albumId,
          status: entryStatus,
          rating: rating.value,
          ratedOn,
          review: parsed.data.review.trim() || null,
          favouriteTracks,
        })
        .onConflictDoUpdate({
          target: [entries.userId, entries.albumId],
          set: {
            status: entryStatus,
            rating: rating.value,
            ratedOn,
            review: parsed.data.review.trim() || null,
            favouriteTracks,
            updatedAt: new Date(),
          },
        })
        .returning({ id: entries.id });

      await tx.delete(entryTags).where(eq(entryTags.entryId, entry.id));

      if (tagNames.length > 0) {
        await tx
          .insert(tags)
          .values(tagNames.map((name) => ({ userId: user.id, name })))
          .onConflictDoNothing();

        const tagRows = await tx
          .select({ id: tags.id })
          .from(tags)
          .where(and(eq(tags.userId, user.id), inArray(tags.name, tagNames)));

        if (tagRows.length > 0) {
          await tx
            .insert(entryTags)
            .values(tagRows.map((tag) => ({ entryId: entry.id, tagId: tag.id })))
            .onConflictDoNothing();
        }
      }

      if (parsed.data.collection === "none") {
        await tx
          .delete(collectionItems)
          .where(
            and(
              eq(collectionItems.userId, user.id),
              eq(collectionItems.albumId, albumId),
            ),
          );
      } else {
        await tx
          .insert(collectionItems)
          .values({
            userId: user.id,
            albumId,
            status: parsed.data.collection,
            format: "vinyl",
          })
          .onConflictDoUpdate({
            target: [collectionItems.userId, collectionItems.albumId],
            set: {
              status: parsed.data.collection,
              format: "vinyl",
              updatedAt: new Date(),
            },
          });
      }
    });
  } catch (error) {
    if (isDesertIslandLimitError(error)) {
      return {
        status: "error",
        message:
          "You already have 5 Desert Island Disks. Remove one before choosing another.",
      };
    }
    console.error("Failed to save entry", error);
    return { status: "error", message: "Could not save your entry." };
  }

  revalidatePath(`/album/${albumId}`);
  revalidatePath("/");

  // The first entry is what puts an album into the TrackRecord.
  if (!existing) {
    await scheduleLidarrSync(user.id, [albumId]);
  }

  // Fill in the sleeve details and tracklist in the background. Re-saving an
  // older entry also backfills albums tracked before enrichment existed.
  if (album.mbid && (!existing || !album.creditsFetchedAt)) {
    await scheduleAlbumEnrichment(albumId);
  }

  // Ratings and favourite tracks can change on every save.
  await scheduleSubsonicAlbumSync(user.id, [albumId]);

  // Only changes that add, remove or reorder Listen Later albums affect the
  // playlist.
  if (entryStatus === "want" || existing?.status === "want") {
    await scheduleSubsonicPlaylistSync(user.id);
  }

  return { status: "saved", message: "Entry saved." };
}

export async function deleteEntry(albumId: string): Promise<void> {
  if (!UUID_PATTERN.test(albumId)) return;

  const db = getDb();
  const user = await requireUser();

  const [deleted] = await db
    .delete(entries)
    .where(and(eq(entries.userId, user.id), eq(entries.albumId, albumId)))
    .returning({ status: entries.status });

  if (deleted?.status === "want") {
    await scheduleSubsonicPlaylistSync(user.id);
  }

  revalidatePath(`/album/${albumId}`);
  revalidatePath("/");
}

/**
 * Removes an auto-saved new entry and restores the collection state that
 * existed before the user started the new-entry draft.
 */
export async function discardEntry(
  albumId: string,
  initialCollectionStatus: "owned" | "wanted" | null,
): Promise<EntryActionState> {
  if (!UUID_PATTERN.test(albumId)) {
    return { status: "error", message: "Album not found." };
  }
  if (
    initialCollectionStatus !== null &&
    initialCollectionStatus !== "owned" &&
    initialCollectionStatus !== "wanted"
  ) {
    return { status: "error", message: "Could not discard the entry." };
  }

  const db = getDb();
  const user = await requireUser();
  let deletedWant = false;

  try {
    await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(entries)
        .where(and(eq(entries.userId, user.id), eq(entries.albumId, albumId)))
        .returning({ status: entries.status });
      deletedWant = deleted?.status === "want";

      if (initialCollectionStatus === null) {
        await tx
          .delete(collectionItems)
          .where(
            and(
              eq(collectionItems.userId, user.id),
              eq(collectionItems.albumId, albumId),
            ),
          );
      } else {
        await tx
          .insert(collectionItems)
          .values({
            userId: user.id,
            albumId,
            status: initialCollectionStatus,
            format: "vinyl",
          })
          .onConflictDoUpdate({
            target: [collectionItems.userId, collectionItems.albumId],
            set: {
              status: initialCollectionStatus,
              format: "vinyl",
              updatedAt: new Date(),
            },
          });
      }
    });
  } catch (error) {
    console.error("Failed to discard entry", error);
    return { status: "error", message: "Could not discard the entry." };
  }

  if (deletedWant) {
    await scheduleSubsonicPlaylistSync(user.id);
  }

  revalidatePath(`/album/${albumId}`);
  revalidatePath("/");
  return { status: "saved", message: "Entry discarded." };
}
