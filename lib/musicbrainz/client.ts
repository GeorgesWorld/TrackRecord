import type {
  AlbumSearchResult,
  ArtistSearchResult,
  ReleaseGroupDetails,
  ReleaseGroupEnrichment,
  Track,
} from "./types";

const MB_BASE = "https://musicbrainz.org/ws/2";
const USER_AGENT =
  "TrackRecord/2.2 (https://github.com/GeorgesWorld/TrackRecord)";

/** MusicBrainz asks for no more than one request per second. */
const MIN_INTERVAL_MS = 1000;
const MAX_ATTEMPTS = 4;
const INTERACTIVE_MAX_ATTEMPTS = 6;
const INTERACTIVE_TRANSPORT_ATTEMPTS = 2;
const BACKGROUND_TIMEOUT_MS = 15_000;
const INTERACTIVE_TIMEOUT_MS = 8_000;
const MAX_COOLDOWN_MS = 60_000;
const SEARCH_TTL_MS = 5 * 60 * 1000;
const SEARCH_STALE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

export type MusicBrainzErrorKind =
  | "aborted"
  | "rate_limit"
  | "unavailable"
  | "timeout"
  | "network"
  | "http";

export class MusicBrainzError extends Error {
  readonly kind: MusicBrainzErrorKind;
  readonly endpoint: string;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(
    message: string,
    info: {
      kind: MusicBrainzErrorKind;
      endpoint: string;
      status?: number;
      retryAfterMs?: number;
    },
  ) {
    super(message);
    this.name = "MusicBrainzError";
    this.kind = info.kind;
    this.endpoint = info.endpoint;
    this.status = info.status;
    this.retryAfterMs = info.retryAfterMs;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export type RequestPriority = "interactive" | "background";

export type MusicBrainzRequestOptions = {
  signal?: AbortSignal;
  priority?: RequestPriority;
};

function abortedError(endpoint: string): MusicBrainzError {
  return new MusicBrainzError("MusicBrainz request cancelled", {
    kind: "aborted",
    endpoint,
  });
}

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

function waitWithSignal(
  ms: number,
  signal: AbortSignal | undefined,
  endpoint: string,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortedError(endpoint));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(abortedError(endpoint));
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - Date.now());
}

type QueueTask = {
  url: string;
  endpoint: string;
  priority: RequestPriority;
  timeoutMs: number;
  signal?: AbortSignal;
  resolve: (response: Response) => void;
  reject: (error: MusicBrainzError) => void;
  cleanupAbort?: () => void;
  started: boolean;
};

const interactiveQueue: QueueTask[] = [];
const backgroundQueue: QueueTask[] = [];
let processingQueue = false;
let lastRequestAt = 0;
let cooldownUntil = 0;

function applyCooldown(retryAfterHeader: string | null): void {
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader) ?? MIN_INTERVAL_MS;
  cooldownUntil = Math.max(
    cooldownUntil,
    Date.now() + Math.min(retryAfterMs, MAX_COOLDOWN_MS),
  );
}

function takeNextTask(): QueueTask | null {
  for (const queue of [interactiveQueue, backgroundQueue]) {
    while (queue.length > 0) {
      const task = queue.shift();
      if (!task) break;
      if (!task.started && task.signal?.aborted) {
        task.started = true;
        task.cleanupAbort?.();
        task.reject(abortedError(task.endpoint));
        continue;
      }
      return task;
    }
  }
  return null;
}

/**
 * Serialises every MusicBrainz request through one queue so we never exceed
 * the 1 request/second guideline. Interactive requests jump ahead of
 * background enrichment/discovery work.
 */
async function processQueue(): Promise<void> {
  if (processingQueue) return;
  processingQueue = true;

  try {
    while (true) {
      const now = Date.now();
      const wait = Math.max(
        lastRequestAt + MIN_INTERVAL_MS - now,
        cooldownUntil - now,
      );
      if (wait > 0) await sleep(wait);

      const task = takeNextTask();
      if (!task) break;

      task.started = true;
      task.cleanupAbort?.();
      lastRequestAt = Date.now();

      const controller = new AbortController();
      let timedOut = false;
      const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, task.timeoutMs);
      const onAbort = () => controller.abort();
      task.signal?.addEventListener("abort", onAbort, { once: true });
      if (task.signal?.aborted) controller.abort();

      try {
        const response = await fetch(task.url, {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "application/json",
          },
          cache: "no-store",
          signal: controller.signal,
        });

        if (response.status === 429 || response.status === 503) {
          applyCooldown(response.headers.get("retry-after"));
        }

        task.resolve(response);
      } catch {
        if (task.signal?.aborted) {
          task.reject(abortedError(task.endpoint));
        } else if (timedOut) {
          task.reject(
            new MusicBrainzError("MusicBrainz request timed out", {
              kind: "timeout",
              endpoint: task.endpoint,
            }),
          );
        } else {
          task.reject(
            new MusicBrainzError("Could not reach MusicBrainz", {
              kind: "network",
              endpoint: task.endpoint,
            }),
          );
        }
      } finally {
        clearTimeout(timeout);
        task.signal?.removeEventListener("abort", onAbort);
      }
    }
  } finally {
    processingQueue = false;
  }
}

function throttledFetch(
  url: string,
  options: {
    endpoint: string;
    priority: RequestPriority;
    timeoutMs: number;
    signal?: AbortSignal;
  },
): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(abortedError(options.endpoint));
      return;
    }

    const task: QueueTask = {
      url,
      endpoint: options.endpoint,
      priority: options.priority,
      timeoutMs: options.timeoutMs,
      signal: options.signal,
      resolve,
      reject,
      started: false,
    };

    const queue =
      options.priority === "interactive" ? interactiveQueue : backgroundQueue;
    queue.push(task);

    if (options.signal) {
      const onAbort = () => {
        if (task.started) return;
        const index = queue.indexOf(task);
        if (index >= 0) queue.splice(index, 1);
        task.started = true;
        task.cleanupAbort?.();
        reject(abortedError(task.endpoint));
      };
      task.cleanupAbort = () =>
        options.signal?.removeEventListener("abort", onAbort);
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    void processQueue();
  });
}

async function mbGet<T>(
  path: string,
  options: MusicBrainzRequestOptions = {},
): Promise<T> {
  const endpoint = path.split("?")[0];
  const priority = options.priority ?? "interactive";
  const interactive = priority === "interactive";
  const maxAttempts = interactive ? INTERACTIVE_MAX_ATTEMPTS : MAX_ATTEMPTS;
  const timeoutMs = interactive
    ? INTERACTIVE_TIMEOUT_MS
    : BACKGROUND_TIMEOUT_MS;
  const signal = options.signal;
  let lastError: MusicBrainzError | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) throw abortedError(endpoint);
    const startedAt = Date.now();
    let response: Response;

    try {
      response = await throttledFetch(`${MB_BASE}${path}`, {
        endpoint,
        priority,
        timeoutMs,
        signal,
      });
    } catch (error) {
      if (error instanceof MusicBrainzError) {
        if (error.kind === "aborted") throw error;
        lastError = error;
      } else {
        lastError = new MusicBrainzError("Could not reach MusicBrainz", {
          kind: "network",
          endpoint,
        });
      }

      const transportAttempts = interactive
        ? INTERACTIVE_TRANSPORT_ATTEMPTS
        : MAX_ATTEMPTS;
      if (attempt >= transportAttempts) {
        console.error("MusicBrainz request failed", {
          endpoint,
          kind: lastError.kind,
          attempts: attempt,
          durationMs: Date.now() - startedAt,
        });
        throw lastError;
      }

      await waitWithSignal(
        1000 * 2 ** (attempt - 1),
        signal,
        endpoint,
      );
      continue;
    }

    if (response.ok) {
      try {
        return (await response.json()) as T;
      } catch {
        throw new MusicBrainzError("MusicBrainz returned invalid JSON", {
          kind: "http",
          status: response.status,
          endpoint,
        });
      }
    }

    if (response.status === 429 || response.status === 503) {
      const retryAfterMs = parseRetryAfterMs(
        response.headers.get("retry-after"),
      );
      const waitMs = Math.min(
        retryAfterMs ?? 1000 * 2 ** (attempt - 1),
        MAX_COOLDOWN_MS,
      );
      lastError = new MusicBrainzError(
        `MusicBrainz temporarily unavailable (${response.status})`,
        {
          kind: response.status === 429 ? "rate_limit" : "unavailable",
          status: response.status,
          endpoint,
          retryAfterMs: retryAfterMs ?? undefined,
        },
      );
      console.warn("MusicBrainz temporarily unavailable", {
        endpoint,
        status: response.status,
        attempt,
        maxAttempts,
        retryAfterMs,
        waitMs,
      });

      if (
        attempt < maxAttempts &&
        (!interactive || retryAfterMs === null || retryAfterMs <= 5000)
      ) {
        await waitWithSignal(waitMs, signal, endpoint);
        continue;
      }
      throw lastError;
    }

    const error = new MusicBrainzError(
      `MusicBrainz request failed (${response.status})`,
      {
        kind: "http",
        status: response.status,
        endpoint,
      },
    );
    console.error("MusicBrainz request failed", {
      endpoint,
      status: response.status,
      attempt,
      durationMs: Date.now() - startedAt,
    });
    throw error;
  }

  throw (
    lastError ??
    new MusicBrainzError("MusicBrainz request failed", {
      kind: "network",
      endpoint,
    })
  );
}

type SharedSearch<T> = {
  controller: AbortController;
  promise: Promise<T>;
  waiters: Set<symbol>;
};

/**
 * Shares an identical in-flight search between callers. If every caller
 * aborts, the underlying MusicBrainz request is aborted as well.
 */
function coalesceSearch<T>(
  map: Map<string, SharedSearch<T>>,
  key: string,
  signal: AbortSignal | undefined,
  loader: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (signal?.aborted) return Promise.reject(abortedError("search"));

  const waiter = Symbol();
  let entry = map.get(key);

  if (!entry) {
    const controller = new AbortController();
    const promise = loader(controller.signal);
    entry = { controller, promise, waiters: new Set([waiter]) };
    const current = entry;
    map.set(key, current);
    const remove = () => {
      if (map.get(key) === current) map.delete(key);
    };
    promise.then(remove, remove);
  } else {
    entry.waiters.add(waiter);
  }

  const current = entry;
  if (!signal) {
    return current.promise.finally(() => {
      current.waiters.delete(waiter);
    });
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
      current.waiters.delete(waiter);
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (current.waiters.size === 0) {
        if (map.get(key) === current) map.delete(key);
        current.controller.abort();
      }
      reject(abortedError("search"));
    };

    signal.addEventListener("abort", onAbort, { once: true });
    current.promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      },
    );
  });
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

type SearchCacheEntry<T> = {
  expiresAt: number;
  staleUntil: number;
  results: T[];
};

function isTransientSearchError(error: unknown): boolean {
  return (
    error instanceof MusicBrainzError &&
    (error.kind === "rate_limit" ||
      error.kind === "unavailable" ||
      error.kind === "timeout" ||
      error.kind === "network")
  );
}

const searchCache = new Map<string, SearchCacheEntry<AlbumSearchResult>>();
const inFlightAlbumSearches = new Map<
  string,
  SharedSearch<AlbumSearchResult[]>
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
  options: MusicBrainzRequestOptions = {},
): Promise<AlbumSearchResult[]> {
  const sanitized = sanitizeQuery(query);
  if (!sanitized) return [];

  const cacheKey = `${sanitized.toLowerCase()}|${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  try {
    return await coalesceSearch(
      inFlightAlbumSearches,
      cacheKey,
      options.signal,
      async (signal) => {
        const params = new URLSearchParams({
          query: sanitized,
          fmt: "json",
          limit: String(limit),
        });
        const data = await mbGet<{ "release-groups"?: RawReleaseGroup[] }>(
          `/release-group/?${params.toString()}`,
          {
            signal,
            priority: options.priority ?? "interactive",
          },
        );

        const results = (data["release-groups"] ?? []).map(mapSearchResult);

        if (searchCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = searchCache.keys().next().value;
          if (oldestKey) searchCache.delete(oldestKey);
        }
        const now = Date.now();
        searchCache.set(cacheKey, {
          expiresAt: now + SEARCH_TTL_MS,
          staleUntil: now + SEARCH_STALE_TTL_MS,
          results,
        });

        return results;
      },
    );
  } catch (error) {
    if (
      cached &&
      cached.staleUntil > Date.now() &&
      isTransientSearchError(error)
    ) {
      return cached.results;
    }
    throw error;
  }
}

const artistSearchCache = new Map<string, SearchCacheEntry<ArtistSearchResult>>();
const inFlightArtistSearches = new Map<
  string,
  SharedSearch<ArtistSearchResult[]>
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
  options: MusicBrainzRequestOptions = {},
): Promise<ArtistSearchResult[]> {
  const sanitized = sanitizeQuery(query);
  if (!sanitized) return [];

  const cacheKey = `${sanitized.toLowerCase()}|${limit}`;
  const cached = artistSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  try {
    return await coalesceSearch(
      inFlightArtistSearches,
      cacheKey,
      options.signal,
      async (signal) => {
        const params = new URLSearchParams({
          query: sanitized,
          fmt: "json",
          limit: String(limit),
        });
        const data = await mbGet<{ artists?: RawArtist[] }>(
          `/artist/?${params.toString()}`,
          {
            signal,
            priority: options.priority ?? "interactive",
          },
        );
        const results = (data.artists ?? []).map(mapArtist);

        if (artistSearchCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = artistSearchCache.keys().next().value;
          if (oldestKey) artistSearchCache.delete(oldestKey);
        }
        const now = Date.now();
        artistSearchCache.set(cacheKey, {
          expiresAt: now + SEARCH_TTL_MS,
          staleUntil: now + SEARCH_STALE_TTL_MS,
          results,
        });

        return results;
      },
    );
  } catch (error) {
    if (
      cached &&
      cached.staleUntil > Date.now() &&
      isTransientSearchError(error)
    ) {
      return cached.results;
    }
    throw error;
  }
}

const discographyCache = new Map<
  string,
  { expiresAt: number; results: AlbumSearchResult[] }
>();
const inFlightDiscographies = new Map<
  string,
  SharedSearch<AlbumSearchResult[]>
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
  options: MusicBrainzRequestOptions = {},
): Promise<AlbumSearchResult[]> {
  const cached = discographyCache.get(artistMbid);
  if (cached && cached.expiresAt > Date.now()) return cached.results;

  return coalesceSearch(
    inFlightDiscographies,
    artistMbid,
    options.signal,
    async (signal) => {
      const results: AlbumSearchResult[] = [];

      for (
        let offset = 0;
        offset < DISCOGRAPHY_MAX;
        offset += DISCOGRAPHY_PAGE_SIZE
      ) {
        const params = new URLSearchParams({
          artist: artistMbid,
          inc: "artist-credits",
          fmt: "json",
          limit: String(DISCOGRAPHY_PAGE_SIZE),
          offset: String(offset),
        });
        const data = await mbGet<{ "release-groups"?: RawReleaseGroup[] }>(
          `/release-group/?${params.toString()}`,
          {
            signal,
            priority: options.priority ?? "interactive",
          },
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
    },
  );
}

/**
 * Browses release groups for one artist. Used by New Releases; the
 * caller caches the result for a day because the list changes slowly.
 */
export async function browseArtistReleaseGroups(
  artistMbid: string,
  options: MusicBrainzRequestOptions = {},
): Promise<AlbumSearchResult[]> {
  const params = new URLSearchParams({
    artist: artistMbid,
    inc: "artist-credits",
    fmt: "json",
    limit: "100",
  });
  const data = await mbGet<{ "release-groups"?: RawReleaseGroup[] }>(
    `/release-group/?${params.toString()}`,
    {
      ...options,
      priority: options.priority ?? "background",
    },
  );

  return (data["release-groups"] ?? []).map(mapSearchResult);
}

export async function getReleaseGroup(
  mbid: string,
  options: MusicBrainzRequestOptions = {},
): Promise<ReleaseGroupDetails> {
  const params = new URLSearchParams({
    inc: "artist-credits+genres",
    fmt: "json",
  });
  const data = await mbGet<RawReleaseGroup>(
    `/release-group/${mbid}?${params.toString()}`,
    options,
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
 * returns its tracklist. Used by background enrichment and manual refresh, then cached by the caller.
 */
export async function getReleaseGroupTracklist(
  mbid: string,
  options: MusicBrainzRequestOptions = {},
): Promise<Track[]> {
  const group = await mbGet<RawReleaseGroup>(
    `/release-group/${mbid}?inc=releases&fmt=json`,
    options,
  );
  const release = pickRepresentativeRelease(group.releases);
  if (!release) return [];

  const releaseData = await mbGet<RawRelease>(
    `/release/${release.id}?inc=recordings&fmt=json`,
    options,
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
  options: MusicBrainzRequestOptions = {},
): Promise<ReleaseGroupEnrichment> {
  const requestOptions = {
    ...options,
    priority: options.priority ?? ("background" as const),
  };
  const group = await mbGet<RawReleaseGroup>(
    `/release-group/${mbid}?inc=releases&fmt=json`,
    requestOptions,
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
    requestOptions,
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
