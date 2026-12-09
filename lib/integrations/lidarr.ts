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

async function lidarrFetch<T>(
  settings: Settings,
  path: string,
  init?: RequestInit,
): Promise<T> {
  if (!settings.lidarrUrl || !settings.lidarrApiKey) {
    throw new LidarrError("Add the Lidarr server address and API key in Settings.");
  }

  let response: Response;
  try {
    response = await fetch(`${apiBase(settings.lidarrUrl)}${path}`, {
      ...init,
      headers: {
        "X-Api-Key": settings.lidarrApiKey,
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
  settings: Settings,
  album: LidarrRequestAlbum,
): Promise<LidarrArtist | null> {
  if (!album.artistMbid) return null;

  const local = await lidarrFetch<LidarrArtist[]>(
    settings,
    `/artist?mbId=${encodeURIComponent(album.artistMbid)}`,
  );
  return local[0] ?? null;
}

async function addArtist(
  settings: Settings,
  album: LidarrRequestAlbum,
): Promise<LidarrArtist> {
  if (!album.artistMbid) {
    throw new LidarrError(
      "This album has no MusicBrainz artist ID. Refresh its metadata first.",
    );
  }

  const results = await lidarrFetch<LidarrArtist[]>(
    settings,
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
    lidarrFetch<LidarrRootFolder[]>(settings, "/rootfolder"),
    lidarrFetch<LidarrProfile[]>(settings, "/qualityprofile"),
    lidarrFetch<LidarrProfile[]>(settings, "/metadataprofile"),
  ]);

  const rootFolder = roots[0];
  const qualityProfile = qualityProfiles[0];
  const metadataProfile = metadataProfiles[0];

  if (!rootFolder || !qualityProfile || !metadataProfile) {
    throw new LidarrError(
      "Lidarr needs a root folder, quality profile and metadata profile before an artist can be added.",
    );
  }

  return lidarrFetch<LidarrArtist>(settings, "/artist", {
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
}

/**
 * Requests a release group in Lidarr, adding the artist first (unmonitored) when
 * it is not already in the Lidarr library.
 */
export async function requestAlbumInLidarr(
  settings: Settings,
  album: LidarrRequestAlbum,
): Promise<LidarrRequestResult> {
  const existing = await lidarrFetch<LidarrAlbum[]>(
    settings,
    `/album?foreignAlbumId=${encodeURIComponent(album.mbid)}`,
  );

  if (existing[0]) {
    if (!existing[0].monitored) {
      await lidarrFetch(settings, `/album/${existing[0].id}`, {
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
    (await findArtist(settings, album)) ?? (await addArtist(settings, album));

  const results = await lidarrFetch<LidarrAlbum[]>(
    settings,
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

  await lidarrFetch(settings, "/album", {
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
