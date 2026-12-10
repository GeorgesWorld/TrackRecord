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

type SubsonicPayload = {
  "subsonic-response"?: {
    status?: string;
    type?: string;
    error?: { code?: number; message?: string };
    searchResult3?: { album?: SubsonicAlbum | SubsonicAlbum[] };
  };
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

function serverType(payload: SubsonicPayload): string {
  return payload["subsonic-response"]?.type?.toLowerCase() ?? "";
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

async function querySubsonic(
  url: string,
  username: string,
  password: string,
  title: string,
  artist: string,
): Promise<SubsonicLookup> {
  const base = url.replace(/\/+$/, "");
  const params = authParams(username, password);
  params.set("query", `${artist} ${title}`.trim());
  params.set("artistCount", "0");
  params.set("albumCount", "10");
  params.set("songCount", "0");

  let response: Response;
  try {
    response = await fetch(`${base}/rest/search3.view?${params.toString()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("Music server lookup failed", error);
    return {
      status: "error",
      message: "Could not reach your music server.",
    };
  }

  let payload: SubsonicPayload;
  try {
    payload = (await response.json()) as SubsonicPayload;
  } catch {
    return {
      status: "error",
      message: "Your music server returned an unreadable response.",
    };
  }

  const body = payload["subsonic-response"];
  if (!response.ok || !body || body.status !== "ok") {
    const message = body?.error?.message;
    return {
      status: "error",
      message: message
        ? `Music server: ${message}`
        : "Your music server rejected the request.",
    };
  }

  const rawAlbums = body.searchResult3?.album;
  const albums = Array.isArray(rawAlbums)
    ? rawAlbums
    : rawAlbums
      ? [rawAlbums]
      : [];

  const match = pickAlbum(albums, title, artist);
  if (!match?.id) return { status: "not-found" };

  const name = match.name ?? match.title ?? title;

  return {
    status: "found",
    name,
    artist: match.artist ?? null,
    year: typeof match.year === "number" ? match.year : null,
    url: albumUrl(base, match.id, serverType(payload)),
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
  const base = url.replace(/\/+$/, "");
  const params = authParams(username, password);

  let response: Response;
  try {
    response = await fetch(`${base}/rest/ping.view?${params.toString()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("Music server test failed", error);
    return {
      status: "error",
      message: "Could not reach your music server. Check the address.",
    };
  }

  let payload: SubsonicPayload;
  try {
    payload = (await response.json()) as SubsonicPayload;
  } catch {
    return {
      status: "error",
      message: "Your music server returned an unreadable response.",
    };
  }

  const body = payload["subsonic-response"];
  if (!response.ok || !body || body.status !== "ok") {
    const message = body?.error?.message;
    return {
      status: "error",
      message: message
        ? `Music server: ${message}`
        : "Your music server rejected the credentials.",
    };
  }

  return { status: "ok" };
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
