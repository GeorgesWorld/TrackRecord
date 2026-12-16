import "server-only";

import type { Settings } from "@/lib/settings";

type LidarrArtist = {
  id: number;
  artistName: string;
  foreignArtistId: string;
  path?: string | null;
  qualityProfileId?: number;
  metadataProfileId?: number;
  rootFolderPath?: string | null;
  [key: string]: unknown;
};

type LidarrAlbum = {
  id: number;
  title: string;
  foreignAlbumId: string;
  artistId?: number;
  monitored?: boolean;
  [key: string]: unknown;
};

type LidarrProfile = { id: number; name?: string };
type LidarrRootFolder = { path: string };

type LidarrConfig = { url: string; apiKey: string };

export type LidarrArtistCache = Map<string, LidarrArtist>;

export type LidarrConnectionInfo = {
  version: string | null;
  profileCount: number;
};

export type LidarrRequestAlbum = {
  mbid: string;
  title: string;
  artist: string;
  artistMbid: string | null;
};

export type LidarrRequestResult = {
  status: "requested" | "already-requested";
  message: string;
};

export class LidarrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LidarrError";
  }
}

function apiBase(url: string): string {
  return `${url.replace(/\/+$/, "")}/api/v1`;
}

function validationMessage(data: unknown, fallback: string): string {
  if (Array.isArray(data)) {
    const messages = data
      .map((entry) =>
        entry && typeof entry === "object" && "errorMessage" in entry
          ? String((entry as { errorMessage?: unknown }).errorMessage ?? "")
          : "",
      )
      .filter(Boolean);
    if (messages.length > 0) return messages.join(" ");
  }

  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (typeof record.message === "string" && record.message) {
      return record.message;
    }
    if (Array.isArray(record.errors)) {
      return record.errors.map(String).join(" ");
    }
  }

  return fallback;
}

function requireConfig(url: string, apiKey: string): LidarrConfig {
  if (!url || !apiKey) {
    throw new LidarrError("Add the Lidarr server address and API key in Settings.");
  }
  return { url, apiKey };
}

async function lidarrFetch<T>(
  config: LidarrConfig,
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBase(config.url)}${path}`, {
      ...init,
      headers: {
        "X-Api-Key": config.apiKey,
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    console.error("Lidarr request failed", path, error);
    throw new LidarrError(
      "Could not reach Lidarr. Check the address and that the server is running.",
    );
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    throw new LidarrError(
      validationMessage(
        data,
        `Lidarr returned ${response.status} ${response.statusText}.`,
      ),
    );
  }

  return data as T;
}

async function findArtist(
  config: LidarrConfig,
  album: LidarrRequestAlbum,
  cache?: LidarrArtistCache,
): Promise<LidarrArtist | null> {
  if (!album.artistMbid) return null;

  const cached = cache?.get(album.artistMbid);
  if (cached) return cached;

  const local = await lidarrFetch<LidarrArtist[]>(
    config,
    `/artist?mbId=${encodeURIComponent(album.artistMbid)}`,
  );

  if (local[0]) {
    cache?.set(album.artistMbid, local[0]);
    return local[0];
  }

  return null;
}

async function addArtist(
  config: LidarrConfig,
  album: LidarrRequestAlbum,
  cache?: LidarrArtistCache,
): Promise<LidarrArtist> {
  if (!album.artistMbid) {
    throw new LidarrError(
      "This album has no MusicBrainz artist ID. Refresh its metadata first.",
    );
  }

  const results = await lidarrFetch<LidarrArtist[]>(
    config,
    `/artist/lookup?term=${encodeURIComponent(album.artist)}`,
  );
  const candidate = results.find(
    (artist) => artist.foreignArtistId === album.artistMbid,
  );

  if (!candidate) {
    throw new LidarrError(
      `Lidarr could not find ${album.artist} on MusicBrainz.`,
    );
  }

  const [roots, qualityProfiles, metadataProfiles] = await Promise.all([
    lidarrFetch<LidarrRootFolder[]>(config, "/rootfolder"),
    lidarrFetch<LidarrProfile[]>(config, "/qualityprofile"),
    lidarrFetch<LidarrProfile[]>(config, "/metadataprofile"),
  ]);

  const rootFolder = roots[0];
  const qualityProfile = qualityProfiles[0];
  const metadataProfile = metadataProfiles[0];

  if (!rootFolder || !qualityProfile || !metadataProfile) {
    throw new LidarrError(
      "Lidarr needs a root folder, quality profile and metadata profile before an artist can be added.",
    );
  }

  const added = await lidarrFetch<LidarrArtist>(config, "/artist", {
    method: "POST",
    body: JSON.stringify({
      ...candidate,
      qualityProfileId: qualityProfile.id,
      metadataProfileId: metadataProfile.id,
      rootFolderPath: rootFolder.path,
      monitored: false,
      monitor: "none",
      addOptions: {
        monitor: "none",
        searchForMissingAlbums: false,
      },
    }),
  });

  cache?.set(album.artistMbid, added);

  return added;
}

/** Verifies the URL and API key against a cheap authenticated endpoint. */
export async function testLidarrConnection(
  url: string,
  apiKey: string,
): Promise<LidarrConnectionInfo> {
  const config = requireConfig(url.trim(), apiKey.trim());

  const [status, profiles] = await Promise.all([
    lidarrFetch<{ version?: string }>(config, "/system/status"),
    lidarrFetch<LidarrProfile[]>(config, "/qualityprofile"),
  ]);

  return {
    version: typeof status?.version === "string" ? status.version : null,
    profileCount: profiles.length,
  };
}

/** Read-only check used by the settings completeness summary. */
export async function checkAlbumInLidarr(
  settings: Settings,
  mbid: string,
): Promise<boolean> {
  const config = requireConfig(settings.lidarrUrl, settings.lidarrApiKey);
  const existing = await lidarrFetch<LidarrAlbum[]>(
    config,
    `/album?foreignAlbumId=${encodeURIComponent(mbid)}`,
  );
  return Boolean(existing[0]);
}

/**
 * Requests a release group in Lidarr, adding the artist first (unmonitored) when
 * it is not already in the Lidarr library.
 */
export async function requestAlbumInLidarr(
  settings: Settings,
  album: LidarrRequestAlbum,
  cache?: LidarrArtistCache,
): Promise<LidarrRequestResult> {
  const config = requireConfig(settings.lidarrUrl, settings.lidarrApiKey);

  const existing = await lidarrFetch<LidarrAlbum[]>(
    config,
    `/album?foreignAlbumId=${encodeURIComponent(album.mbid)}`,
  );

  if (existing[0]) {
    if (!existing[0].monitored) {
      await lidarrFetch(config, `/album/${existing[0].id}`, {
        method: "PUT",
        body: JSON.stringify({ ...existing[0], monitored: true }),
      });
    }

    return {
      status: "already-requested",
      message: "This album is already in Lidarr.",
    };
  }

  const artist =
    (await findArtist(config, album, cache)) ??
    (await addArtist(config, album, cache));

  const results = await lidarrFetch<LidarrAlbum[]>(
    config,
    `/album/lookup?term=${encodeURIComponent(
      `${album.artist} ${album.title}`,
    )}`,
  );
  const candidate = results.find(
    (result) => result.foreignAlbumId === album.mbid,
  );

  if (!candidate) {
    throw new LidarrError(
      "Lidarr could not find this release group. It may not be available on MusicBrainz.",
    );
  }

  await lidarrFetch(config, "/album", {
    method: "POST",
    body: JSON.stringify({
      ...candidate,
      monitored: true,
      artist,
      addOptions: {
        searchForNewAlbum: true,
      },
    }),
  });

  return {
    status: "requested",
    message: "Requested in Lidarr. It will appear in the activity queue.",
  };
}
