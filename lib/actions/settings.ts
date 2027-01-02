"use server";

import { parse } from "csv-parse/sync";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import type { SettingsActionState } from "@/lib/actions/types";
import {
  cacheAlbumFromMusicBrainz,
  scheduleAlbumEnrichment,
} from "@/lib/albums";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  albums,
  appSettings,
  collectionItems,
  entries,
  entryTags,
  tags,
} from "@/lib/db/schema";
import { resetDiscovery } from "@/lib/discovery";
import { encryptSecret } from "@/lib/crypto/credentials";
import { scheduleSubsonicPlaylistSync } from "@/lib/integrations/subsonic-sync";
import { scheduleIntegrationStatusCheck } from "@/lib/integrations/status";
import {
  LidarrError,
  testLidarrConnection,
} from "@/lib/integrations/lidarr";
import { scheduleLidarrSync } from "@/lib/integrations/lidarr-sync";
import { testListenBrainzConnection } from "@/lib/integrations/listenbrainz";
import { scheduleSubsonicAlbumSync } from "@/lib/integrations/subsonic-sync";
import { testSubsonicConnection } from "@/lib/integrations/subsonic";
import { searchReleaseGroups } from "@/lib/musicbrainz/client";
import type { Track } from "@/lib/musicbrainz/types";
import {
  getSettings,
  isHomeView,
  isReleaseThreshold,
  isSubsonicSyncMode,
} from "@/lib/settings";

const MAX_CREDENTIAL_LENGTH = 500;
const MAX_IMPORT_ROWS = 500;
const MAX_IMPORT_BYTES = 512 * 1024;
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 40;
const MAX_GENRES = 8;
const MAX_GENRE_LENGTH = 40;
const MAX_REVIEW_LENGTH = 4000;
const MAX_TRACK_TITLE = 200;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_RATINGS = new Set([
  0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7,
]);

function readField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string"
    ? value.trim().slice(0, MAX_CREDENTIAL_LENGTH)
    : "";
}

function normalizeUrl(value: string): string | null {
  if (!value) return "";
  const trimmed = value.replace(/\/+$/, "");
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:"
      ? trimmed
      : null;
  } catch {
    return null;
  }
}

export type PreferenceUpdate =
  | { key: "homeView"; value: string }
  | { key: "homeFullWidth"; value: boolean }
  | { key: "releaseThreshold"; value: string }
  | { key: "newReleaseWindowMonths"; value: number }
  | { key: "recommendationMinListens"; value: number }
  | { key: "subsonicSyncMode"; value: string }
  | { key: "subsonicListenLaterPlaylist"; value: boolean };

/** Saves one preference at a time for auto-saving Settings controls. */
export async function updatePreference(
  update: PreferenceUpdate,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const previous = await getSettings(user.id);
  let patch: Partial<typeof appSettings.$inferInsert>;
  let resetSearch = false;
  let syncPlaylist = false;

  switch (update.key) {
    case "homeView":
      if (!isHomeView(update.value)) {
        return { status: "error", message: "Choose a valid default home view." };
      }
      patch = { homeView: update.value };
      break;
    case "homeFullWidth":
      if (typeof update.value !== "boolean") {
        return { status: "error", message: "Choose a valid home width." };
      }
      patch = { homeFullWidth: update.value };
      break;
    case "releaseThreshold":
      if (!isReleaseThreshold(update.value)) {
        return { status: "error", message: "Choose a valid release threshold." };
      }
      patch = { releaseThreshold: update.value };
      resetSearch = previous.releaseThreshold !== update.value;
      break;
    case "newReleaseWindowMonths":
      if (
        !Number.isInteger(update.value) ||
        update.value < 1 ||
        update.value > 60
      ) {
        return {
          status: "error",
          message: "Choose a release window between 1 and 60 months.",
        };
      }
      patch = { newReleaseWindowMonths: update.value };
      resetSearch = previous.newReleaseWindowMonths !== update.value;
      break;
    case "recommendationMinListens":
      if (
        !Number.isInteger(update.value) ||
        update.value < 1 ||
        update.value > 10
      ) {
        return {
          status: "error",
          message: "Choose between 1 and 10 listens for recommendations.",
        };
      }
      patch = { recommendationMinListens: update.value };
      resetSearch = previous.recommendationMinListens !== update.value;
      break;
    case "subsonicSyncMode":
      if (user.role !== "admin") {
        return {
          status: "error",
          message: "Subsonic / Navidrome is available to admin accounts only.",
        };
      }
      if (!isSubsonicSyncMode(update.value)) {
        return { status: "error", message: "Choose a valid sync mode." };
      }
      patch = { subsonicSyncMode: update.value };
      break;
    case "subsonicListenLaterPlaylist":
      if (user.role !== "admin") {
        return {
          status: "error",
          message: "Subsonic / Navidrome is available to admin accounts only.",
        };
      }
      if (typeof update.value !== "boolean") {
        return { status: "error", message: "Choose a valid playlist setting." };
      }
      patch = { subsonicListenLaterPlaylist: update.value };
      syncPlaylist = update.value;
      break;
    default:
      return { status: "error", message: "Unknown setting." };
  }

  const updatedAt = new Date();
  await getDb()
    .insert(appSettings)
    .values({ userId: user.id, ...patch, updatedAt })
    .onConflictDoUpdate({
      target: appSettings.userId,
      set: { ...patch, updatedAt },
    });

  if (resetSearch) {
    await resetDiscovery(user.id);
    revalidatePath("/search");
  }
  if (syncPlaylist) {
    await scheduleSubsonicPlaylistSync(user.id);
  }

  revalidatePath("/");
  revalidatePath("/settings");
  return { status: "saved", message: "Saved." };
}

/**
 * Validates the Lidarr address and API key before saving them, so a broken
 * integration never replaces working credentials.
 */
export async function testLidarrSettings(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  if (user.role !== "admin") {
    return {
      status: "error",
      message: "Lidarr is available to admin accounts only.",
    };
  }

  const current = await getSettings(user.id);
  const rawUrl = readField(formData, "lidarrUrl");
  const rawApiKey = readField(formData, "lidarrApiKey");
  const url = normalizeUrl(rawUrl);
  const apiKey = rawApiKey || current.lidarrApiKey;

  // Clearing both fields disables the integration without requiring a test.
  if (!rawUrl && !rawApiKey) {
    const updatedAt = new Date();
    await getDb()
      .insert(appSettings)
      .values({
        userId: user.id,
        lidarrUrl: "",
        lidarrApiKey: "",
        updatedAt,
      })
      .onConflictDoUpdate({
        target: appSettings.userId,
        set: { lidarrUrl: "", lidarrApiKey: "", updatedAt },
      });
    revalidatePath("/");
    revalidatePath("/settings");
    return { status: "saved", message: "Saved." };
  }

  if (!url) {
    return {
      status: "error",
      message: "The Lidarr server address must start with http:// or https://.",
    };
  }

  if (!apiKey) {
    return { status: "error", message: "Add the Lidarr API key to test it." };
  }

  let connection;
  try {
    connection = await testLidarrConnection(url, apiKey);
  } catch (error) {
    if (error instanceof LidarrError) {
      return { status: "error", message: error.message };
    }

    console.error("Failed to test Lidarr", error);
    return {
      status: "error",
      message: "Could not reach Lidarr. Check the address and that it is running.",
    };
  }

  const updatedAt = new Date();

  await getDb()
    .insert(appSettings)
    .values({
      userId: user.id,
      homeView: current.homeView,
      releaseThreshold: current.releaseThreshold,
      lidarrUrl: url,
      lidarrApiKey: encryptSecret(apiKey),
      updatedAt,
    })
    .onConflictDoUpdate({
      target: appSettings.userId,
      set: {
        lidarrUrl: url,
        lidarrApiKey: encryptSecret(apiKey),
        updatedAt,
      },
    });

  revalidatePath("/");
  revalidatePath("/settings");
  await scheduleIntegrationStatusCheck(user.id);

  const version = connection.version
    ? `Lidarr ${connection.version}`
    : "Lidarr";

  return {
    status: "saved",
    message:
      connection.profileCount === 0
        ? `${version} connected, but it has no quality profile yet. Add one in Lidarr before requesting albums.`
        : `${version} connected. Credentials saved.`,
  };
}

/**
 * Validates the ListenBrainz username (and token when supplied) before saving
 * the integration and the recommendation threshold that belongs to it.
 */
export async function testListenBrainzSettings(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const current = await getSettings(user.id);
  const username = readField(formData, "listenbrainzUsername");
  const rawToken = readField(formData, "listenbrainzToken");
  const token = rawToken || current.listenbrainzToken;
  const recommendationMinListens = Number.parseInt(
    readField(formData, "recommendationMinListens"),
    10,
  );

  if (
    !Number.isInteger(recommendationMinListens) ||
    recommendationMinListens < 1 ||
    recommendationMinListens > 10
  ) {
    return {
      status: "error",
      message: "Choose between 1 and 10 listens for recommendations.",
    };
  }

  const updatedAt = new Date();

  // Clearing both fields disables the integration without requiring a test.
  if (!username && !rawToken) {
    await getDb()
      .insert(appSettings)
      .values({
        userId: user.id,
        listenbrainzUsername: "",
        listenbrainzToken: "",
        recommendationMinListens,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: appSettings.userId,
        set: {
          listenbrainzUsername: "",
          listenbrainzToken: "",
          recommendationMinListens,
          updatedAt,
        },
      });

    await resetDiscovery(user.id);
    revalidatePath("/settings");
    revalidatePath("/search");
    return { status: "saved", message: "Saved." };
  }

  if (!username) {
    return {
      status: "error",
      message: "Add your ListenBrainz username to test it.",
    };
  }

  const result = await testListenBrainzConnection(username, token);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  await getDb()
    .insert(appSettings)
    .values({
      userId: user.id,
      listenbrainzUsername: username,
      listenbrainzToken: encryptSecret(token),
      recommendationMinListens,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: appSettings.userId,
      set: {
        listenbrainzUsername: username,
        listenbrainzToken: encryptSecret(token),
        recommendationMinListens,
        updatedAt,
      },
    });

  await resetDiscovery(user.id);
  revalidatePath("/settings");
  revalidatePath("/search");

  return { status: "saved", message: "Saved." };
}

/** Validates Subsonic/Navidrome credentials before saving them. */
export async function testSubsonicSettings(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  if (user.role !== "admin") {
    return {
      status: "error",
      message: "Subsonic / Navidrome is available to admin accounts only.",
    };
  }

  const current = await getSettings(user.id);
  const rawUrl = readField(formData, "subsonicUrl");
  const url = normalizeUrl(rawUrl);
  const username = readField(formData, "subsonicUsername");
  const rawPassword = readField(formData, "subsonicPassword");
  const password = rawPassword || current.subsonicPassword;
  const subsonicSyncMode = readField(formData, "subsonicSyncMode") || "off";
  const subsonicListenLaterPlaylist =
    formData.get("subsonicListenLaterPlaylist") === "on";

  // Clearing all fields disables the integration and its sync mode.
  if (!rawUrl && !username && !rawPassword) {
    const updatedAt = new Date();
    await getDb()
      .insert(appSettings)
      .values({
        userId: user.id,
        subsonicUrl: "",
        subsonicUsername: "",
        subsonicPassword: "",
        subsonicSyncMode: "off",
        subsonicListenLaterPlaylist: false,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: appSettings.userId,
        set: {
          subsonicUrl: "",
          subsonicUsername: "",
          subsonicPassword: "",
          subsonicSyncMode: "off",
          subsonicListenLaterPlaylist: false,
          updatedAt,
        },
      });
    revalidatePath("/settings");
    return { status: "saved", message: "Saved." };
  }

  if (!url) {
    return {
      status: "error",
      message: "The music server address must start with http:// or https://.",
    };
  }

  if (!username || !password) {
    return {
      status: "error",
      message: "Add the music server username and password to test them.",
    };
  }

  if (!isSubsonicSyncMode(subsonicSyncMode)) {
    return { status: "error", message: "Choose a valid sync mode." };
  }

  const result = await testSubsonicConnection(url, username, password);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  const updatedAt = new Date();

  await getDb()
    .insert(appSettings)
    .values({
      userId: user.id,
      subsonicUrl: url,
      subsonicUsername: username,
      subsonicPassword: encryptSecret(password),
      subsonicSyncMode,
      subsonicListenLaterPlaylist,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: appSettings.userId,
      set: {
        subsonicUrl: url,
        subsonicUsername: username,
        subsonicPassword: encryptSecret(password),
        subsonicSyncMode,
        subsonicListenLaterPlaylist,
        updatedAt,
      },
    });

  if (subsonicListenLaterPlaylist) {
    await scheduleSubsonicPlaylistSync(user.id);
  }
  await scheduleIntegrationStatusCheck(user.id);

  revalidatePath("/settings");

  return { status: "saved", message: "Saved." };
}

type ImportRow = Record<string, string>;

function cell(row: ImportRow, ...names: string[]): string {
  for (const name of names) {
    const value = row[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split("|")) {
    const name = part.trim().replace(/\s+/g, " ").slice(0, MAX_TAG_LENGTH);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
    if (result.length >= MAX_TAGS) break;
  }

  return result;
}

function parseGenres(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split("|")) {
    const name = part.trim().replace(/\s+/g, " ").slice(0, MAX_GENRE_LENGTH);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
    if (result.length >= MAX_GENRES) break;
  }

  return result;
}

type ParsedRating = { ok: true; value: string | null } | { ok: false };

function parseRating(raw: string): ParsedRating {
  if (!raw) return { ok: true, value: null };

  const numeric = Number(raw);
  if (!Number.isFinite(numeric) || !ALLOWED_RATINGS.has(numeric)) {
    return { ok: false };
  }
  return { ok: true, value: numeric.toFixed(1) };
}

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function parseDateAdded(
  raw: string,
): { ok: true; value: Date | null } | { ok: false } {
  if (!raw) return { ok: true, value: null };
  if (isValidDateOnly(raw)) {
    return { ok: true, value: new Date(`${raw}T00:00:00.000Z`) };
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(raw)) return { ok: false };
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return { ok: false };
  return { ok: true, value: parsed };
}

type ParsedImportRow = {
  mbid: string;
  title: string;
  artist: string;
  year: number | null;
  rating: string | null;
  status: "want" | "listened";
  ratedOn: string | null;
  dateAdded: Date | null;
  collection: "none" | "owned" | "wanted";
  review: string | null;
  tags: string[];
  genres: string[] | null;
  favouriteTracks: string[];
};

function parseImportRow(row: ImportRow): ParsedImportRow | string {
  const mbid = cell(row, "mbid", "musicbrainz_id");
  const title = cell(row, "title", "album", "album_title");
  const artist = cell(row, "artist", "artist_name");

  if (mbid && !UUID_PATTERN.test(mbid)) {
    return "mbid is not a valid MusicBrainz release-group id.";
  }
  if (!mbid && (!title || !artist)) {
    return "provide an mbid, or both title and artist.";
  }

  const rawYear = cell(row, "year");
  let year: number | null = null;
  if (rawYear) {
    const parsedYear = Number(rawYear);
    if (
      !Number.isInteger(parsedYear) ||
      parsedYear < 1000 ||
      parsedYear > 2100
    ) {
      return "year must be a four-digit number.";
    }
    year = parsedYear;
  }

  const rating = parseRating(cell(row, "rating", "stars"));
  if (!rating.ok) {
    return "rating must be empty, 0.5–5.0, 6 (Loved) or 7 (Desert Island Disk).";
  }

  const rawStatus = cell(row, "status").toLowerCase();
  let status: "want" | "listened";
  if (!rawStatus) {
    status = rating.value ? "listened" : "want";
  } else if (rawStatus === "listened" || rawStatus === "rated") {
    if (!rating.value) {
      return "status listened requires a rating; leave status blank for Listen Later.";
    }
    status = "listened";
  } else if (
    rawStatus === "want" ||
    rawStatus === "listen later" ||
    rawStatus === "listen-later"
  ) {
    if (rating.value) {
      return "a rated entry cannot be Listen Later; use status listened or leave it blank.";
    }
    status = "want";
  } else {
    return 'status must be "listened" or "want".';
  }

  const dateAddedResult = parseDateAdded(cell(row, "date_added"));
  if (!dateAddedResult.ok) {
    return "date_added must use YYYY-MM-DD or an ISO 8601 timestamp.";
  }
  const dateAdded = dateAddedResult.value;

  const rawRatedOn = cell(
    row,
    "rated_on",
    "listened_on",
    "listened",
    "date_listened",
  );
  if (rawRatedOn && !isValidDateOnly(rawRatedOn)) {
    return "rated_on must use YYYY-MM-DD.";
  }
  if (status === "want" && rawRatedOn) {
    return "a Listen Later entry cannot have a rated date.";
  }

  const ratedOn =
    status === "listened"
      ? rawRatedOn ||
        (dateAdded
          ? dateAdded.toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10))
      : null;

  const rawCollection = cell(row, "collection", "vinyl");
  let collection: "none" | "owned" | "wanted";
  if (!rawCollection || rawCollection === "none") {
    collection = "none";
  } else if (
    rawCollection === "owned" ||
    rawCollection === "in vinyl collection"
  ) {
    collection = "owned";
  } else if (
    rawCollection === "wanted" ||
    rawCollection === "vinyl wanted"
  ) {
    collection = "wanted";
  } else {
    return 'collection must be "owned", "wanted", or empty.';
  }

  const favouriteTracks = cell(row, "favourite_tracks", "favorite_tracks")
    .split("|")
    .map((value) => value.trim().slice(0, MAX_TRACK_TITLE))
    .filter(Boolean)
    .slice(0, 3);

  const rawGenres = cell(row, "genres", "genre");
  const genres = rawGenres ? parseGenres(rawGenres) : null;

  return {
    mbid,
    title,
    artist,
    year,
    rating: rating.value,
    status,
    ratedOn,
    dateAdded,
    collection,
    review:
      cell(row, "review", "notes").slice(0, MAX_REVIEW_LENGTH) || null,
    tags: parseTags(cell(row, "tags")),
    genres,
    favouriteTracks,
  };
}

export async function importAlbums(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const file = formData.get("file");

  if (
    typeof file !== "object" ||
    file === null ||
    typeof (file as File).text !== "function"
  ) {
    return { status: "error", message: "Choose a CSV file to import." };
  }

  if (file.size > MAX_IMPORT_BYTES) {
    return {
      status: "error",
      message: "The CSV is larger than 512 KB. Split it into smaller files.",
    };
  }

  const text = await file.text();
  let rows: ImportRow[];

  try {
    rows = parse(text, {
      bom: true,
      columns: (header: string[]) =>
        header.map((name) =>
          name.trim().toLowerCase().replace(/\s+/g, "_"),
        ),
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    }) as ImportRow[];
  } catch {
    return {
      status: "error",
      message: "Could not read the CSV. Check the header row and quoting.",
    };
  }

  if (rows.length === 0) {
    return { status: "error", message: "The CSV has no album rows." };
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    return {
      status: "error",
      message: `Import at most ${MAX_IMPORT_ROWS} rows at a time.`,
    };
  }

  const db = getDb();
  const errors: string[] = [];
  const newAlbumIds: string[] = [];
  const syncedAlbumIds: string[] = [];
  let imported = 0;

  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2; // header is line 1
    const parsed = parseImportRow(row);

    if (typeof parsed === "string") {
      errors.push(`Row ${rowNumber}: ${parsed}`);
      continue;
    }

    let album;
    try {
      const mbid =
        parsed.mbid ||
        (
          await searchReleaseGroups(
            `${parsed.artist} ${parsed.title}`.trim(),
            5,
          )
        )[0]?.mbid;

      if (!mbid) {
        errors.push(
          `Row ${rowNumber}: no MusicBrainz match for “${parsed.artist} – ${parsed.title}”.`,
        );
        continue;
      }

      album = await cacheAlbumFromMusicBrainz(mbid);
    } catch {
      errors.push(`Row ${rowNumber}: could not load album metadata.`);
      continue;
    }

    const tracklist = Array.isArray(album.tracklist)
      ? (album.tracklist as Track[])
      : [];
    const positionByTitle = new Map<string, number>();
    for (const track of tracklist) {
      positionByTitle.set(track.title.trim().toLowerCase(), track.position);
    }

    const favouriteTracks = parsed.favouriteTracks.map((title) => ({
      title,
      position: positionByTitle.get(title.toLowerCase()) ?? null,
    }));

    try {
      const [existingEntry] = await db
        .select({ id: entries.id })
        .from(entries)
        .where(
          and(eq(entries.userId, user.id), eq(entries.albumId, album.id)),
        )
        .limit(1);
      const isNewAlbum = !existingEntry;

      await db.transaction(async (tx) => {
        const updateValues = {
          status: parsed.status,
          rating: parsed.rating,
          ratedOn: parsed.ratedOn,
          review: parsed.review,
          favouriteTracks,
          updatedAt: new Date(),
          ...(parsed.dateAdded ? { createdAt: parsed.dateAdded } : {}),
        };

        const [entry] = await tx
          .insert(entries)
          .values({
            userId: user.id,
            albumId: album.id,
            status: parsed.status,
            rating: parsed.rating,
            ratedOn: parsed.ratedOn,
            ...(parsed.dateAdded ? { createdAt: parsed.dateAdded } : {}),
            review: parsed.review,
            favouriteTracks,
          })
          .onConflictDoUpdate({
            target: [entries.userId, entries.albumId],
            set: updateValues,
          })
          .returning({ id: entries.id });

        await tx.delete(entryTags).where(eq(entryTags.entryId, entry.id));

        if (parsed.tags.length > 0) {
          await tx
            .insert(tags)
            .values(parsed.tags.map((name) => ({ userId: user.id, name })))
            .onConflictDoNothing();

          const tagRows = await tx
            .select({ id: tags.id })
            .from(tags)
            .where(
              and(eq(tags.userId, user.id), inArray(tags.name, parsed.tags)),
            );

          if (tagRows.length > 0) {
            await tx
              .insert(entryTags)
              .values(
                tagRows.map((tag) => ({ entryId: entry.id, tagId: tag.id })),
              )
              .onConflictDoNothing();
          }
        }

        if (parsed.collection === "none") {
          await tx
            .delete(collectionItems)
            .where(
              and(
                eq(collectionItems.userId, user.id),
                eq(collectionItems.albumId, album.id),
              ),
            );
        } else {
          await tx
            .insert(collectionItems)
            .values({
              userId: user.id,
              albumId: album.id,
              status: parsed.collection,
              format: "vinyl",
            })
            .onConflictDoUpdate({
              target: [collectionItems.userId, collectionItems.albumId],
              set: {
                status: parsed.collection,
                format: "vinyl",
                updatedAt: new Date(),
              },
            });
        }

        if (parsed.genres && parsed.genres.length > 0) {
          await tx
            .update(albums)
            .set({ genres: parsed.genres })
            .where(eq(albums.id, album.id));
        }
      });

      imported += 1;
      syncedAlbumIds.push(album.id);
      if (isNewAlbum) newAlbumIds.push(album.id);
    } catch (error) {
      const message = String(
        error instanceof Error ? error.message : "Could not save the row.",
      );
      errors.push(
        `Row ${rowNumber}: ${
          message.includes("desert island limit")
            ? "the Desert Island Disk limit is already reached."
            : "could not save the entry."
        }`,
      );
    }
  }

  if (imported > 0) {
    revalidatePath("/");
    await scheduleLidarrSync(user.id, newAlbumIds);
    await scheduleSubsonicAlbumSync(user.id, syncedAlbumIds);
    for (const albumId of syncedAlbumIds) {
      await scheduleAlbumEnrichment(albumId);
    }
  }

  if (imported === 0) {
    return {
      status: "error",
      message:
        errors.length > 0
          ? `No rows imported. ${errors.slice(0, 4).join(" ")}`
          : "No rows imported.",
    };
  }

  const summary = `Imported ${imported} row${imported === 1 ? "" : "s"}.`;
  return {
    status: "saved",
    message:
      errors.length > 0
        ? `${summary} Skipped ${errors.length}: ${errors.slice(0, 4).join(" ")}`
        : summary,
  };
}

export async function clearListenBrainzToken(): Promise<void> {
  const user = await requireUser();
  await getDb()
    .update(appSettings)
    .set({ listenbrainzToken: "", updatedAt: new Date() })
    .where(eq(appSettings.userId, user.id));
  await resetDiscovery(user.id);
  revalidatePath("/settings");
  revalidatePath("/search");
}

export async function clearLidarrApiKey(): Promise<void> {
  const user = await requireUser();
  if (user.role !== "admin") return;

  await getDb()
    .update(appSettings)
    .set({ lidarrApiKey: "", updatedAt: new Date() })
    .where(eq(appSettings.userId, user.id));
  revalidatePath("/settings");
}

export async function clearSubsonicPassword(): Promise<void> {
  const user = await requireUser();
  if (user.role !== "admin") return;

  await getDb()
    .update(appSettings)
    .set({
      subsonicPassword: "",
      subsonicSyncMode: "off",
      updatedAt: new Date(),
    })
    .where(eq(appSettings.userId, user.id));
  revalidatePath("/settings");
}