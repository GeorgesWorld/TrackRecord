"use client";

import { useEffect, useId, useState } from "react";

import { AlbumCover } from "@/components/album-cover";
import { ArtistDiscographyDialog } from "@/components/artist-discography-dialog";
import { LogAlbumButton } from "@/components/log-album-button";
import type {
  ArtistSearchResult,
  SearchResult,
} from "@/lib/musicbrainz/types";

type SectionState = {
  status: "idle" | "loading" | "success" | "error";
  results: SearchResult[];
  error?: string;
  notice?: string;
};

const idleSection: SectionState = {
  status: "idle",
  results: [],
};

export default function SearchClient() {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [albumState, setAlbumState] = useState<SectionState>(idleSection);
  const [artistState, setArtistState] = useState<SectionState>(idleSection);
  const [localAlbums, setLocalAlbums] = useState<SearchResult[]>([]);
  const [selectedArtist, setSelectedArtist] =
    useState<ArtistSearchResult | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const isIdle = query.trim().length < 2;
  const isSearching =
    albumState.status === "loading" || artistState.status === "loading";

  useEffect(() => {
    const trimmed = query.trim();

    if (trimmed.length < 2) return;

    const controller = new AbortController();

    async function load(
      kind: "album" | "artist",
      setSection: (state: SectionState) => void,
    ) {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&kind=${kind}`,
          { signal: controller.signal },
        );

        const data = (await response.json().catch(() => ({}))) as {
          results?: SearchResult[];
          notice?: string;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(
            data.error ??
              "Could not reach MusicBrainz. Try again in a moment.",
          );
        }

        if (controller.signal.aborted) return;
        setSection({
          status: "success",
          results: data.results ?? [],
          notice: data.notice,
        });
      } catch (cause) {
        if (controller.signal.aborted) return;
        setSection({
          status: "error",
          results: [],
          error:
            cause instanceof Error
              ? cause.message
              : "Could not reach MusicBrainz. Try again in a moment.",
        });
      }
    }

    const timer = setTimeout(async () => {
      setAlbumState({ status: "loading", results: [] });
      setArtistState({ status: "loading", results: [] });
      setLocalAlbums([]);

      // Local matches render immediately while MusicBrainz is queried.
      void fetch(
        `/api/search?q=${encodeURIComponent(trimmed)}&kind=local`,
        { signal: controller.signal },
      )
        .then((response) =>
          response.ok
            ? (response.json() as Promise<{ results?: SearchResult[] }>)
            : null,
        )
        .then((data) => {
          if (!controller.signal.aborted && data?.results) {
            setLocalAlbums(data.results);
          }
        })
        .catch(() => undefined);

      // Wait for album results before starting the secondary artist search so
      // retries for the primary results are not delayed behind artist calls.
      await load("album", setAlbumState);
      if (!controller.signal.aborted) {
        await load("artist", setArtistState);
      }
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, retryNonce]);

  const albumResults =
    albumState.status === "loading" || albumState.status === "error"
      ? localAlbums
      : albumState.results;
  const results = [...artistState.results, ...albumResults].sort(
    (left, right) =>
      (right.kind === "artist" ? right.artist.score : right.album.score) -
      (left.kind === "artist" ? left.artist.score : left.album.score),
  );
  const albumFailedWithLocalMatches =
    albumState.status === "error" && localAlbums.length > 0;
  const errorMessages = [
    albumState.status === "error" && !albumFailedWithLocalMatches
      ? albumState.error ??
        "Album results are unavailable right now."
      : null,
    artistState.status === "error"
      ? artistState.error ??
        "Artist results are unavailable right now."
      : null,
  ].filter((message): message is string => message !== null);
  const notices = [
    albumFailedWithLocalMatches
      ? "MusicBrainz is temporarily unavailable. Showing matches from your TrackRecord."
      : null,
    albumState.notice,
    artistState.notice,
    !isSearching && errorMessages.length === 1 && results.length > 0
      ? errorMessages[0]
      : null,
  ].filter((notice): notice is string => Boolean(notice));

  return (
    <div className="mt-8">
      <label
        htmlFor={inputId}
        className="mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase"
      >
        Album or artist
      </label>
      <div className="relative">
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="e.g. Random Access Memories"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-xl border border-line bg-surface px-4 py-3.5 pr-12 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
        {!isIdle && isSearching ? (
          <span
            aria-hidden
            className="absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-accent/30 border-t-accent"
          />
        ) : null}
      </div>

      <div aria-live="polite" className="mt-6">
        {isIdle ? (
          <p className="text-sm text-muted">
            Type at least two characters to search. Pressing enter is not
            required.
          </p>
        ) : null}

        {!isIdle &&
        !isSearching &&
        results.length === 0 &&
        errorMessages.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            <p>{errorMessages[0]}</p>
            <button
              type="button"
              onClick={() => setRetryNonce((value) => value + 1)}
              className="rounded-md border border-danger/40 px-3 py-1.5 text-xs font-medium text-cream transition-colors hover:border-danger/70"
            >
              Try again
            </button>
          </div>
        ) : null}

        {!isIdle && notices.length > 0 ? (
          <div className="mb-3 space-y-2">
            {notices.map((notice, index) => (
              <p
                key={`${notice}-${index}`}
                className="rounded-lg border border-line bg-surface/60 px-4 py-3 text-xs text-muted"
              >
                {notice}
              </p>
            ))}
          </div>
        ) : null}

        {!isIdle &&
        !isSearching &&
        results.length === 0 &&
        errorMessages.length === 0 ? (
          <p className="text-sm text-muted">
            No matches for “{query.trim()}”. Try the artist name as well.
          </p>
        ) : null}

        {!isIdle && results.length > 0 ? (
          <>
            <p className="mb-3 text-xs tracking-[0.16em] text-muted uppercase">
              {results.length} result
              {results.length === 1 ? "" : "s"}
            </p>
            <ul className="space-y-2">
              {results.map((result) => {
                if (result.kind === "artist") {
                  const artist = result.artist;
                  const displayType =
                    artist.type === "Person" ? "Artist" : artist.type;
                  const details = [
                    displayType,
                    artist.country,
                    artist.disambiguation,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <li key={`artist-${artist.mbid}`}>
                      <button
                        type="button"
                        onClick={() => setSelectedArtist(artist)}
                        aria-haspopup="dialog"
                        className="flex w-full items-center gap-4 rounded-xl border border-line bg-surface/60 p-3 text-left transition-colors hover:border-line/80 hover:bg-surface-raised/60"
                      >
                        <AlbumCover
                          src={null}
                          alt={`${artist.name} artist`}
                          title={artist.name}
                          className="size-16 shrink-0 rounded-full border border-line/60"
                        />

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-cream">
                            {artist.name}
                          </p>
                          <p className="truncate text-sm text-muted">
                            {details || "Artist"}
                          </p>
                          <p className="mt-0.5 text-[11px] tracking-[0.12em] text-accent/80 uppercase">
                            View discography
                          </p>
                        </div>

                        <span className="hidden shrink-0 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[10px] tracking-[0.14em] text-accent uppercase sm:inline-flex">
                          Discography →
                        </span>
                      </button>
                    </li>
                  );
                }

                const album = result.album;

                return (
                  <li
                    key={`album-${album.mbid}`}
                    className="flex items-center gap-4 rounded-xl border border-line bg-surface/60 p-3 transition-colors hover:border-line/80 hover:bg-surface-raised/60"
                  >
                    <AlbumCover
                      src={album.coverUrl}
                      alt={`${album.title} cover`}
                      title={album.title}
                      sizes="64px"
                      className="size-16 shrink-0 rounded-lg border border-line/60"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-cream">
                        {album.title}
                      </p>
                      <p className="truncate text-sm text-muted">
                        {album.artist || "Unknown artist"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted/80">
                        {[album.year ?? "Year unknown", album.primaryType]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <a
                        href={`https://musicbrainz.org/release-group/${album.mbid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="hidden rounded-md border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-cream sm:inline-block"
                      >
                        MusicBrainz ↗
                      </a>
                      <LogAlbumButton
                        mbid={album.mbid}
                        trackedAlbumId={album.trackedAlbumId}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </div>

      {selectedArtist ? (
        <ArtistDiscographyDialog
          artist={selectedArtist}
          onClose={() => setSelectedArtist(null)}
        />
      ) : null}
    </div>
  );
}
