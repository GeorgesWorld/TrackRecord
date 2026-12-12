import type {
  AlbumSearchResult,
  ArtistSearchResult,
  ReleaseGroupDetails,
  ReleaseGroupEnrichment,
  Track,
} from "./types";

const MB_BASE = "https://musicbrainz.org/ws/2";
const USER_AGENT =
  "TrackRecord/1.0 (https://github.com/GeorgesWorld/TrackRecord)";

/** MusicBrainz asks for no more than one request per second. */
const MIN_INTERVAL_MS = 1000;
const MAX_ATTEMPTS = 4;
const SEARCH_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

type RawArtistCredit = {
  name: string;
  joinphrase?: string;
  artist?: { id?: string; name?: string };
};

type RawReleaseGroup = {
  id: string;
  title: string;
  score?: number;
  "first-release-date"?: string;
  "primary-type"?: string;
  "secondary-types"?: string[];
  "artist-credit"?: RawArtistCredit[];
  genres?: { name: string; count?: number }[];
  releases?: RawReleaseLink[];
};

type RawReleaseLink = {
  id: string;
  status?: string;
  date?: string;
};

type RawLabelInfo = {
  "catalog-number"?: string;
  label?: { name?: string };
};

type RawRelation = {
  type?: string;
  artist?: { name?: string };
};

type RawRelease = {
  media?: RawMedium[];
  "label-info"?: RawLabelInfo[];
  relations?: RawRelation[];
};

type RawArtist = {
  id: string;
  name: string;
  "sort-name"?: string;
  score?: number;
  disambiguation?: string;
  type?: string;
  country?: string;
};

type RawTrack = {
  position?: number;
  number?: string;
  title: string;
  length?: number | null;
  recording?: { id?: string };
};

type RawMedium = { position?: number; tracks?: RawTrack[] };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Serialises every MusicBrainz request through a single queue so that we
 * never exceed the 1 request/second guideline, even across concurrent
 * searches. Retries are spaced separately.
 */
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

function throttledFetch(url: string): Promise<Response> {
  const run = async (): Promise<Response> => {
    const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    return fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  };

  const result = queue.then(run, run);
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function mbGet<T>(path: string): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const response = await throttledFetch(`${MB_BASE}${path}`);

    if (response.ok) {
      return (await response.json()) as T;
    }

    if (response.status === 429 || response.status === 503) {
      lastError = new Error(
        `MusicBrainz temporarily unavailable (${response.status})`,
      );
      if (attempt < MAX_ATTEMPTS) {
        await sleep(1000 * 2 ** (attempt - 1));
      }
      continue;
    }

    throw new Error(`MusicBrainz request failed (${response.status})`);
  }

  throw lastError ?? new Error("MusicBrainz request failed");
}

function sanitizeQuery(value: string): string {
  // Strip Lucene operators so user input cannot change the query semantics.
  return value
    .replace(/[^\p{L}\p{N}\s'’.,]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function joinArtistCredits(credits?: RawArtistCredit[]): string {
  if (!credits?.length) return "";
  return credits
    .map((credit) => `${credit.name}${credit.joinphrase ?? ""}`)
    .join("");
}

function yearFromDate(date?: string): number | null {
  const year = date?.slice(0, 4);
  return year && /^\d{4}$/.test(year) ? Number(year) : null;
}

export function coverArtUrl(mbid: string): string {
  return `https://coverartarchive.org/release-group/${mbid}/front-250`;
}

const searchCache = new Map<
  string,
  { expiresAt: number; results: AlbumSearchResult[] }
>();

function mapSearchResult(group: RawReleaseGroup): AlbumSearchResult {
  return {
    mbid: group.id,
    title: group.title,
    artist: joinArtistCredits(group["artist-credit"]),
    artistMbid: group["artist-credit"]?.[0]?.artist?.id ?? null,
    year: yearFromDate(group["first-release-date"]),
    releaseDate: group["first-release-date"] ?? null,
    primaryType: group["primary-type"] ?? null,
    secondaryTypes: group["secondary-types"] ?? [],
    coverUrl: coverArtUrl(group.id),
    score: group.score ?? 0,
  };
}

export async function searchReleaseGroups(
  query: string,
  limit = 25,
): Promise<AlbumSearchResult[]> {
  const sanitized = sanitizeQuery(query);
  if (!sanitized) return [];

  const cacheKey = `${sanitized.toLowerCase()}|${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  const params = new URLSearchParams({
    query: sanitized,
    fmt: "json",
    limit: String(limit),
  });
  const data = await mbGet<{ "release-groups"?: RawReleaseGroup[] }>(
    `/release-group/?${params.toString()}`,
  );

  const results = (data["release-groups"] ?? []).map(mapSearchResult);

  if (searchCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(cacheKey, {
    expiresAt: Date.now() + SEARCH_TTL_MS,
    results,
  });

  return results;
}

const artistSearchCache = new Map<
  string,
  { expiresAt: number; results: ArtistSearchResult[] }
>();

function mapArtist(artist: RawArtist): ArtistSearchResult {
  return {
    mbid: artist.id,
    name: artist.name,
    sortName: artist["sort-name"] ?? artist.name,
    disambiguation: artist.disambiguation ?? null,
    type: artist.type ?? null,
    country: artist.country ?? null,
    score: artist.score ?? 0,
  };
}

/** Searches MusicBrainz artists. Artists are shown above album results. */
export async function searchArtists(
  query: string,
  limit = 5,
): Promise<ArtistSearchResult[]> {
  const sanitized = sanitizeQuery(query);
  if (!sanitized) return [];

  const cacheKey = `${sanitized.toLowerCase()}|${limit}`;
  const cached = artistSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  const params = new URLSearchParams({
    query: sanitized,
    fmt: "json",
    limit: String(limit),
  });
  const data = await mbGet<{ artists?: RawArtist[] }>(
    `/artist/?${params.toString()}`,
  );
  const results = (data.artists ?? []).map(mapArtist);

  if (artistSearchCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = artistSearchCache.keys().next().value;
    if (oldestKey) artistSearchCache.delete(oldestKey);
  }
  artistSearchCache.set(cacheKey, {
    expiresAt: Date.now() + SEARCH_TTL_MS,
    results,
  });

  return results;
}

const discographyCache = new Map<
  string,
  { expiresAt: number; results: AlbumSearchResult[] }
>();
const DISCOGRAPHY_TTL_MS = 10 * 60 * 1000;
const DISCOGRAPHY_PAGE_SIZE = 100;
const DISCOGRAPHY_MAX = 500;

/**
 * Fetches an artist's release groups page by page so the discography dialog is
 * not limited to the first 100 entries. Cached briefly because browsing is
 * rate-limited to one request per second.
 */
export async function getArtistDiscography(
  artistMbid: string,
): Promise<AlbumSearchResult[]> {
  const cached = discographyCache.get(artistMbid);
  if (cached && cached.expiresAt > Date.now()) return cached.results;

  const results: AlbumSearchResult[] = [];

  for (let offset = 0; offset < DISCOGRAPHY_MAX; offset += DISCOGRAPHY_PAGE_SIZE) {
    const params = new URLSearchParams({
      artist: artistMbid,
      inc: "artist-credits",
      fmt: "json",
      limit: String(DISCOGRAPHY_PAGE_SIZE),
      offset: String(offset),
    });
    const data = await mbGet<{ "release-groups"?: RawReleaseGroup[] }>(
      `/release-group/?${params.toString()}`,
    );
    const page = (data["release-groups"] ?? []).map(mapSearchResult);
    results.push(...page);

    if (page.length < DISCOGRAPHY_PAGE_SIZE) break;
  }

  if (discographyCache.size >= 50) {
    const oldestKey = discographyCache.keys().next().value;
    if (oldestKey) discographyCache.delete(oldestKey);
  }
  discographyCache.set(artistMbid, {
    expiresAt: Date.now() + DISCOGRAPHY_TTL_MS,
    results,
  });

  return results;
}

/**
 * Browses release groups for one artist. Used by New Releases; the
 * caller caches the result for a day because the list changes slowly.
 */
export async function browseArtistReleaseGroups(
  artistMbid: string,
): Promise<AlbumSearchResult[]> {
  const params = new URLSearchParams({
    artist: artistMbid,
    inc: "artist-credits",
    fmt: "json",
    limit: "100",
  });
  const data = await mbGet<{ "release-groups"?: RawReleaseGroup[] }>(
    `/release-group/?${params.toString()}`,
  );

  return (data["release-groups"] ?? []).map(mapSearchResult);
}

export async function getReleaseGroup(
  mbid: string,
): Promise<ReleaseGroupDetails> {
  const params = new URLSearchParams({
    inc: "artist-credits+genres",
    fmt: "json",
  });
  const data = await mbGet<RawReleaseGroup>(
    `/release-group/${mbid}?${params.toString()}`,
  );

  const genres = Array.from(
    new Set(
      (data.genres ?? [])
        .filter((genre) => genre.name.trim())
        .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
        .map((genre) => genre.name.trim()),
    ),
  );

  return {
    mbid: data.id,
    title: data.title,
    artist: joinArtistCredits(data["artist-credit"]),
    artistMbid: data["artist-credit"]?.[0]?.artist?.id ?? null,
    year: yearFromDate(data["first-release-date"]),
    primaryType: data["primary-type"] ?? null,
    genres,
  };
}

function pickRepresentativeRelease(
  releases: RawReleaseLink[] | undefined,
): RawReleaseLink | null {
  if (!releases?.length) return null;
  const official = releases.filter((release) => release.status === "Official");
  const candidates = (official.length ? official : releases)
    .slice()
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  return candidates[0] ?? null;
}

function tracksFromRelease(release: RawRelease): Track[] {
  // Number tracks sequentially so multi-disc releases do not restart at 1.
  let position = 0;
  return (release.media ?? []).flatMap((medium) =>
    (medium.tracks ?? []).map((track) => {
      position += 1;
      return {
        position,
        title: track.title,
        length: track.length ?? null,
        recordingMbid: track.recording?.id ?? null,
      };
    }),
  );
}

/**
 * Resolves a representative official release for the release group and
 * returns its tracklist. Fetched only on demand and cached by the caller.
 */
export async function getReleaseGroupTracklist(mbid: string): Promise<Track[]> {
  const group = await mbGet<RawReleaseGroup>(
    `/release-group/${mbid}?inc=releases&fmt=json`,
  );
  const release = pickRepresentativeRelease(group.releases);
  if (!release) return [];

  const releaseData = await mbGet<RawRelease>(
    `/release/${release.id}?inc=recordings&fmt=json`,
  );
  return tracksFromRelease(releaseData);
}

const ARTWORK_RELATION_LABELS: Record<string, string> = {
  artwork: "Artwork by",
  design: "Design by",
  illustration: "Illustration by",
  photography: "Photography by",
  "graphic design": "Graphic design by",
};

/**
 * Fetches the tracklist plus the release-level details the Record Wall sleeve
 * shows. The worker caches the result once per album.
 */
export async function getReleaseGroupEnrichment(
  mbid: string,
): Promise<ReleaseGroupEnrichment> {
  const group = await mbGet<RawReleaseGroup>(
    `/release-group/${mbid}?inc=releases&fmt=json`,
  );
  const release = pickRepresentativeRelease(group.releases);
  if (!release) {
    return {
      tracks: [],
      label: null,
      catalogNumber: null,
      artworkCredit: null,
    };
  }

  const releaseData = await mbGet<RawRelease>(
    `/release/${release.id}?inc=recordings+labels+artist-rels&fmt=json`,
  );

  const label =
    releaseData["label-info"]
      ?.find((info) => info.label?.name?.trim())
      ?.label?.name?.trim() ?? null;
  const catalogNumber =
    releaseData["label-info"]
      ?.find((info) => info["catalog-number"]?.trim())
      ?.["catalog-number"]?.trim() ?? null;

  const seen = new Set<string>();
  const credits: string[] = [];
  for (const relation of releaseData.relations ?? []) {
    const type = relation.type?.trim().toLowerCase();
    const artist = relation.artist?.name?.trim();
    if (!type || !artist) continue;
    const prefix = ARTWORK_RELATION_LABELS[type];
    if (!prefix) continue;
    const credit = `${prefix} ${artist}`;
    if (seen.has(credit)) continue;
    seen.add(credit);
    credits.push(credit);
  }

  return {
    tracks: tracksFromRelease(releaseData),
    label,
    catalogNumber,
    artworkCredit: credits.length > 0 ? credits.join(", ") : null,
  };
}
