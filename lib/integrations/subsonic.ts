import "server-only";

import { createHash, randomBytes } from "node:crypto";

import type { Settings } from "@/lib/settings";

type SubsonicAlbum = {
  id?: string;
  name?: string;
  title?: string;
  artist?: string;
  year?: number;
  songCount?: number;
};

type SubsonicSong = {
  id?: string;
  title?: string;
  name?: string;
};

type SubsonicResponse = {
  status?: string;
  type?: string;
  error?: { code?: number; message?: string };
  searchResult3?: { album?: SubsonicAlbum | SubsonicAlbum[] };
  album?: { song?: SubsonicSong | SubsonicSong[] };
};

type SubsonicPayload = {
  "subsonic-response"?: SubsonicResponse;
};

export type SubsonicLookup =
  | {
      status: "found";
      name: string;
      artist: string | null;
      year: number | null;
      url: string;
    }
  | { status: "not-found" }
  | { status: "not-configured" }
  | { status: "error"; message: string };

export type SubsonicTestResult =
  | { status: "ok" }
  | { status: "error"; message: string };

export type SubsonicAlbumSyncResult =
  | {
      status: "synced";
      ratingSynced: boolean;
      tracksStarred: number;
      tracksSkipped: number;
      tracksFailed: number;
    }
  | { status: "not-found" }
  | { status: "not-configured" }
  | { status: "error"; message: string };

const cacheTtlMs = 10 * 60 * 1000;
const cacheLimit = 200;

const lookupCache = new Map<
  string,
  { expiresAt: number; value: SubsonicLookup }
>();

function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function albumUrl(base: string, id: string, type: string): string {
  const root = base.replace(/\/+$/, "");
  const albumId = encodeURIComponent(id);

  // Navidrome exposes the album page under /app; other Subsonic forks use the
  // older fragment route without the /show suffix.
  return type === "navidrome"
    ? `${root}/app/#/album/${albumId}/show`
    : `${root}/app/#/album/${albumId}`;
}

function authParams(username: string, password: string): URLSearchParams {
  const salt = randomBytes(8).toString("hex");
  const token = createHash("md5")
    .update(`${password}${salt}`)
    .digest("hex");

  return new URLSearchParams({
    u: username,
    t: token,
    s: salt,
    v: "1.16.1",
    c: "TrackRecord",
    f: "json",
  });
}

type SubsonicCall =
  | { ok: true; body: SubsonicResponse }
  | { ok: false; message: string };

async function callSubsonic(
  url: string,
  username: string,
  password: string,
  endpoint: string,
  extra: Record<string, string> = {},
): Promise<SubsonicCall> {
  const base = url.replace(/\/+$/, "");
  const params = authParams(username, password);
  for (const [key, value] of Object.entries(extra)) params.set(key, value);

  let response: Response;
  try {
    response = await fetch(
      `${base}/rest/${endpoint}.view?${params.toString()}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch (error) {
    console.error(`Music server ${endpoint} failed`, error);
    return { ok: false, message: "Could not reach your music server." };
  }

  let payload: SubsonicPayload;
  try {
    payload = (await response.json()) as SubsonicPayload;
  } catch {
    return {
      ok: false,
      message: "Your music server returned an unreadable response.",
    };
  }

  const body = payload["subsonic-response"];
  if (!response.ok || !body || body.status !== "ok") {
    const message = body?.error?.message;
    return {
      ok: false,
      message: message
        ? `Music server: ${message}`
        : "Your music server rejected the request.",
    };
  }

  return { ok: true, body };
}

function pickAlbum(
  albums: SubsonicAlbum[],
  title: string,
  artist: string,
): SubsonicAlbum | null {
  const wantedTitle = normalize(title);
  const wantedArtist = normalize(artist);

  const sameTitle = albums.filter(
    (album) => normalize(album.name ?? album.title ?? "") === wantedTitle,
  );

  return (
    sameTitle.find((album) => normalize(album.artist ?? "") === wantedArtist) ??
    sameTitle[0] ??
    null
  );
}

type AlbumSearch =
  | { status: "found"; album: SubsonicAlbum; type: string }
  | { status: "not-found" }
  | { status: "error"; message: string };

async function searchSubsonicAlbum(
  url: string,
  username: string,
  password: string,
  title: string,
  artist: string,
): Promise<AlbumSearch> {
  const result = await callSubsonic(url, username, password, "search3", {
    query: `${artist} ${title}`.trim(),
    artistCount: "0",
    albumCount: "10",
    songCount: "0",
  });

  if (!result.ok) return { status: "error", message: result.message };

  const rawAlbums = result.body.searchResult3?.album;
  const albums = Array.isArray(rawAlbums)
    ? rawAlbums
    : rawAlbums
      ? [rawAlbums]
      : [];

  const match = pickAlbum(albums, title, artist);
  if (!match?.id) return { status: "not-found" };

  return {
    status: "found",
    album: match,
    type: result.body.type?.toLowerCase() ?? "",
  };
}

async function querySubsonic(
  url: string,
  username: string,
  password: string,
  title: string,
  artist: string,
): Promise<SubsonicLookup> {
  const result = await searchSubsonicAlbum(
    url,
    username,
    password,
    title,
    artist,
  );

  if (result.status === "error") return result;
  if (result.status === "not-found") return { status: "not-found" };

  const { album, type } = result;
  if (!album.id) return { status: "not-found" };

  return {
    status: "found",
    name: album.name ?? album.title ?? title,
    artist: album.artist ?? null,
    year: typeof album.year === "number" ? album.year : null,
    url: albumUrl(url, album.id, type),
  };
}

/**
 * Calls the Subsonic ping endpoint with the supplied credentials. Saving only
 * happens after this succeeds, so a typo never replaces working credentials.
 */
export async function testSubsonicConnection(
  url: string,
  username: string,
  password: string,
): Promise<SubsonicTestResult> {
  const result = await callSubsonic(url, username, password, "ping");

  if (!result.ok) {
    return {
      status: "error",
      message:
        result.message === "Could not reach your music server."
          ? "Could not reach your music server. Check the address."
          : result.message,
    };
  }

  return { status: "ok" };
}

function toStarRating(rating: string): number {
  const numeric = Number(rating);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  if (numeric >= 6) return 5;
  return Math.min(5, Math.max(1, Math.round(numeric)));
}

function albumSongs(
  album: SubsonicResponse["album"],
): SubsonicSong[] {
  const raw = album?.song;
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

/**
 * Pushes one album's TrackRecord rating and favourite tracks to the music
 * server. Ratings are rounded to Subsonic's 1–5 scale (Loved and Desert
 * Island become five stars); stars are only added, never removed.
 */
export async function syncAlbumToSubsonic(
  settings: Settings,
  album: {
    title: string;
    artist: string;
    rating: string | null;
    favouriteTracks: { title: string }[];
    syncRatings: boolean;
    syncFavourites: boolean;
  },
): Promise<SubsonicAlbumSyncResult> {
  if (
    !settings.subsonicUrl ||
    !settings.subsonicUsername ||
    !settings.subsonicPassword
  ) {
    return { status: "not-configured" };
  }

  const search = await searchSubsonicAlbum(
    settings.subsonicUrl,
    settings.subsonicUsername,
    settings.subsonicPassword,
    album.title,
    album.artist,
  );

  if (search.status === "error") return search;
  if (search.status === "not-found" || !search.album.id) {
    return { status: "not-found" };
  }

  const albumId = search.album.id;
  let ratingSynced = false;

  if (album.syncRatings && album.rating) {
    const result = await callSubsonic(
      settings.subsonicUrl,
      settings.subsonicUsername,
      settings.subsonicPassword,
      "setRating",
      { id: albumId, rating: String(toStarRating(album.rating)) },
    );
    if (!result.ok) return { status: "error", message: result.message };
    ratingSynced = true;
  }

  let tracksStarred = 0;
  let tracksSkipped = 0;
  let tracksFailed = 0;

  if (album.syncFavourites) {
    const wanted = Array.from(
      new Set(
        album.favouriteTracks
          .map((track) => track.title.trim())
          .filter(Boolean),
      ),
    );

    if (wanted.length > 0) {
      const result = await callSubsonic(
        settings.subsonicUrl,
        settings.subsonicUsername,
        settings.subsonicPassword,
        "getAlbum",
        { id: albumId },
      );

      if (!result.ok) return { status: "error", message: result.message };

      const songs = albumSongs(result.body.album);
      for (const title of wanted) {
        const match = songs.find(
          (song) => normalize(song.title ?? song.name ?? "") === normalize(title),
        );

        if (!match?.id) {
          tracksSkipped += 1;
          continue;
        }

        const star = await callSubsonic(
          settings.subsonicUrl,
          settings.subsonicUsername,
          settings.subsonicPassword,
          "star",
          { id: match.id },
        );

        if (star.ok) tracksStarred += 1;
        else tracksFailed += 1;
      }
    }
  }

  return {
    status: "synced",
    ratingSynced,
    tracksStarred,
    tracksSkipped,
    tracksFailed,
  };
}

/** Checks whether an album already exists on a Subsonic-compatible server. */
export async function lookupAlbumOnSubsonic(
  settings: Settings,
  album: { title: string; artist: string },
): Promise<SubsonicLookup> {
  if (
    !settings.subsonicUrl ||
    !settings.subsonicUsername ||
    !settings.subsonicPassword
  ) {
    return { status: "not-configured" };
  }

  const key = [
    settings.subsonicUrl,
    settings.subsonicUsername,
    normalize(album.artist),
    normalize(album.title),
  ].join("|");

  const cached = lookupCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const value = await querySubsonic(
    settings.subsonicUrl,
    settings.subsonicUsername,
    settings.subsonicPassword,
    album.title,
    album.artist,
  );

  if (value.status !== "error") {
    if (lookupCache.size >= cacheLimit) {
      const oldest = lookupCache.keys().next().value;
      if (oldest) lookupCache.delete(oldest);
    }
    lookupCache.set(key, { expiresAt: Date.now() + cacheTtlMs, value });
  }

  return value;
}
