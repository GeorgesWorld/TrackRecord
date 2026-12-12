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
  track?: number;
  discNumber?: number;
};

type SubsonicPlaylist = {
  id?: string;
  name?: string;
};

type SubsonicResponse = {
  status?: string;
  type?: string;
  error?: { code?: number; message?: string };
  searchResult3?: { album?: SubsonicAlbum | SubsonicAlbum[] };
  album?: { song?: SubsonicSong | SubsonicSong[] };
  playlists?: { playlist?: SubsonicPlaylist | SubsonicPlaylist[] };
  playlist?: {
    id?: string;
    name?: string;
    entry?: SubsonicSong | SubsonicSong[];
  };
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

export type SubsonicPlaylistSyncResult =
  | {
      status: "synced";
      tracksAdded: number;
      albumsAdded: number;
      albumsNotFound: number;
    }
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
  extra: Record<string, string | readonly string[]> = {},
): Promise<SubsonicCall> {
  const base = url.replace(/\/+$/, "");
  const params = authParams(username, password);
  for (const [key, value] of Object.entries(extra)) {
    if (typeof value === "string") {
      params.set(key, value);
    } else {
      for (const item of value) params.append(key, item);
    }
  }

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

const LISTEN_LATER_PLAYLIST = "Listen Later";
const PLAYLIST_CHUNK = 100;
const albumSongsCache = new Map<
  string,
  { expiresAt: number; value: { albumId: string; songIds: string[] } }
>();

function albumSongsCacheKey(
  settings: Settings,
  title: string,
  artist: string,
): string {
  return [
    settings.subsonicUrl,
    settings.subsonicUsername,
    normalize(artist),
    normalize(title),
  ].join("|");
}

async function resolveAlbumSongIds(
  settings: Settings,
  title: string,
  artist: string,
): Promise<
  | { status: "found"; albumId: string; songIds: string[] }
  | { status: "not-found" }
  | { status: "error"; message: string }
> {
  const key = albumSongsCacheKey(settings, title, artist);
  const cached = albumSongsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { status: "found", ...cached.value };
  }

  const search = await searchSubsonicAlbum(
    settings.subsonicUrl,
    settings.subsonicUsername,
    settings.subsonicPassword,
    title,
    artist,
  );
  if (search.status === "error") return search;
  if (search.status === "not-found" || !search.album.id) {
    return { status: "not-found" };
  }

  const albumId = search.album.id;
  const result = await callSubsonic(
    settings.subsonicUrl,
    settings.subsonicUsername,
    settings.subsonicPassword,
    "getAlbum",
    { id: albumId },
  );
  if (!result.ok) return { status: "error", message: result.message };

  const songs = albumSongs(result.body.album)
    .slice()
    .sort(
      (left, right) =>
        (left.discNumber ?? 0) - (right.discNumber ?? 0) ||
        (left.track ?? 0) - (right.track ?? 0),
    );

  const songIds = songs
    .map((song) => song.id)
    .filter((id): id is string => Boolean(id));

  if (songIds.length > 0) {
    albumSongsCache.set(key, {
      expiresAt: Date.now() + cacheTtlMs,
      value: { albumId, songIds },
    });
  }

  return { status: "found", albumId, songIds };
}

async function findListenLaterPlaylist(
  settings: Settings,
): Promise<
  | { status: "found"; id: string }
  | { status: "not-found" }
  | { status: "error"; message: string }
> {
  const result = await callSubsonic(
    settings.subsonicUrl,
    settings.subsonicUsername,
    settings.subsonicPassword,
    "getPlaylists",
  );
  if (!result.ok) return { status: "error", message: result.message };

  const raw = result.body.playlists?.playlist;
  const playlists = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const match = playlists.find(
    (playlist) =>
      typeof playlist.name === "string" &&
      normalize(playlist.name) === normalize(LISTEN_LATER_PLAYLIST),
  );

  return match?.id
    ? { status: "found", id: match.id }
    : { status: "not-found" };
}

async function playlistSongIds(
  settings: Settings,
  playlistId: string,
): Promise<{ ok: true; ids: string[] } | { ok: false; message: string }> {
  const result = await callSubsonic(
    settings.subsonicUrl,
    settings.subsonicUsername,
    settings.subsonicPassword,
    "getPlaylist",
    { id: playlistId },
  );
  if (!result.ok) return { ok: false, message: result.message };

  const raw = result.body.playlist?.entry;
  const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];

  return {
    ok: true,
    ids: entries
      .map((entry) => entry.id)
      .filter((id): id is string => Boolean(id)),
  };
}

/**
 * Rebuilds the "Listen Later" playlist so it contains every supplied album, in
 * order. Tracks inside an album follow the server's disc and track numbers.
 */
export async function syncListenLaterPlaylist(
  settings: Settings,
  albums: { title: string; artist: string }[],
): Promise<SubsonicPlaylistSyncResult> {
  if (
    !settings.subsonicUrl ||
    !settings.subsonicUsername ||
    !settings.subsonicPassword
  ) {
    return { status: "not-configured" };
  }

  const desired: string[] = [];
  const seen = new Set<string>();
  let albumsAdded = 0;
  let albumsNotFound = 0;

  for (const album of albums) {
    const resolved = await resolveAlbumSongIds(
      settings,
      album.title,
      album.artist,
    );

    if (resolved.status === "error") return resolved;
    if (resolved.status === "not-found") {
      albumsNotFound += 1;
      continue;
    }

    albumsAdded += 1;
    for (const songId of resolved.songIds) {
      if (seen.has(songId)) continue;
      seen.add(songId);
      desired.push(songId);
    }
  }

  const existing = await findListenLaterPlaylist(settings);
  if (existing.status === "error") return existing;

  if (existing.status === "not-found") {
    if (desired.length === 0) {
      return {
        status: "synced",
        tracksAdded: 0,
        albumsAdded,
        albumsNotFound,
      };
    }

    const create = await callSubsonic(
      settings.subsonicUrl,
      settings.subsonicUsername,
      settings.subsonicPassword,
      "createPlaylist",
      {
        name: LISTEN_LATER_PLAYLIST,
        songId: desired.slice(0, PLAYLIST_CHUNK),
        public: "false",
      },
    );
    if (!create.ok) {
      return { status: "error", message: create.message };
    }

    if (desired.length > PLAYLIST_CHUNK) {
      let playlistId = create.body.playlist?.id;
      if (!playlistId) {
        const found = await findListenLaterPlaylist(settings);
        if (found.status !== "found") {
          return {
            status: "error",
            message: "Could not find the new Listen Later playlist.",
          };
        }
        playlistId = found.id;
      }

      for (
        let index = PLAYLIST_CHUNK;
        index < desired.length;
        index += PLAYLIST_CHUNK
      ) {
        const add = await callSubsonic(
          settings.subsonicUrl,
          settings.subsonicUsername,
          settings.subsonicPassword,
          "updatePlaylist",
          {
            playlistId,
            songIdToAdd: desired.slice(index, index + PLAYLIST_CHUNK),
          },
        );
        if (!add.ok) return { status: "error", message: add.message };
      }
    }

    return {
      status: "synced",
      tracksAdded: desired.length,
      albumsAdded,
      albumsNotFound,
    };
  }

  const current = await playlistSongIds(settings, existing.id);
  if (!current.ok) return { status: "error", message: current.message };

  const same =
    current.ids.length === desired.length &&
    current.ids.every((id, index) => id === desired[index]);

  if (!same) {
    const removals = current.ids
      .map((_, index) => String(current.ids.length - 1 - index));

    for (let index = 0; index < removals.length; index += PLAYLIST_CHUNK) {
      const remove = await callSubsonic(
        settings.subsonicUrl,
        settings.subsonicUsername,
        settings.subsonicPassword,
        "updatePlaylist",
        {
          playlistId: existing.id,
          songIndexToRemove: removals.slice(index, index + PLAYLIST_CHUNK),
        },
      );
      if (!remove.ok) {
        return { status: "error", message: remove.message };
      }
    }

    for (let index = 0; index < desired.length; index += PLAYLIST_CHUNK) {
      const add = await callSubsonic(
        settings.subsonicUrl,
        settings.subsonicUsername,
        settings.subsonicPassword,
        "updatePlaylist",
        {
          playlistId: existing.id,
          songIdToAdd: desired.slice(index, index + PLAYLIST_CHUNK),
        },
      );
      if (!add.ok) {
        return { status: "error", message: add.message };
      }
    }
  }

  return {
    status: "synced",
    tracksAdded: same ? 0 : desired.length,
    albumsAdded,
    albumsNotFound,
  };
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
