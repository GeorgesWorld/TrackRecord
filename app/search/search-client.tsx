"use client";

import { useEffect, useId, useState } from "react";

import { AlbumCover } from "@/components/album-cover";
import { ArtistDiscographyDialog } from "@/components/artist-discography-dialog";
import { LogAlbumButton } from "@/components/log-album-button";
import type {
  AlbumSearchResult,
  ArtistSearchResult,
} from "@/lib/musicbrainz/types";

type SearchState = {
  status: "idle" | "loading" | "success" | "error";
  artists: ArtistSearchResult[];
  albums: AlbumSearchResult[];
  error?: string;
};

const initialState: SearchState = {
  status: "idle",
  artists: [],
  albums: [],
};

export default function SearchClient() {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>(initialState);
  const [selectedArtist, setSelectedArtist] =
    useState<ArtistSearchResult | null>(null);

  const isIdle = query.trim().length < 2;

  useEffect(() => {
    const trimmed = query.trim();

    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState((previous) => ({ ...previous, status: "loading" }));

      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error(`Search failed with ${response.status}`);
        }

        const data = (await response.json()) as {
          artists: ArtistSearchResult[];
          albums: AlbumSearchResult[];
        };
        setState({
          status: "success",
          artists: data.artists,
          albums: data.albums,
        });
      } catch {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          artists: [],
          albums: [],
          error: "Could not reach MusicBrainz. Try again in a moment.",
        });
      }
    }, 350);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  const resultCount = state.artists.length + state.albums.length;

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
        {state.status === "loading" ? (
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

        {!isIdle && state.status === "error" ? (
          <p className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {state.error}
          </p>
        ) : null}

        {!isIdle && state.status === "success" && resultCount === 0 ? (
          <p className="text-sm text-muted">
            No matches for “{query.trim()}”. Try the artist name as well.
          </p>
        ) : null}

        {!isIdle && state.status === "success" && resultCount > 0 ? (
          <>
            <p className="mb-3 text-xs tracking-[0.16em] text-muted uppercase">
              {resultCount} result{resultCount === 1 ? "" : "s"}
            </p>
            <ul className="space-y-2">
              {state.artists.map((artist) => {
                const details = [
                  artist.type,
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
                          Artist · View discography
                        </p>
                      </div>

                      <span className="hidden shrink-0 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[10px] tracking-[0.14em] text-accent uppercase sm:inline-flex">
                        Discography →
                      </span>
                    </button>
                  </li>
                );
              })}

              {state.albums.map((result) => (
                <li
                  key={result.mbid}
                  className="flex items-center gap-4 rounded-xl border border-line bg-surface/60 p-3 transition-colors hover:border-line/80 hover:bg-surface-raised/60"
                >
                  <AlbumCover
                    src={result.coverUrl}
                    alt={`${result.title} cover`}
                    title={result.title}
                    className="size-16 shrink-0 rounded-lg border border-line/60"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-cream">
                      {result.title}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {result.artist || "Unknown artist"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted/80">
                      {[result.year ?? "Year unknown", result.primaryType]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={`https://musicbrainz.org/release-group/${result.mbid}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hidden rounded-md border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-cream sm:inline-block"
                    >
                      MusicBrainz ↗
                    </a>
                    <LogAlbumButton mbid={result.mbid} />
                  </div>
                </li>
              ))}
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
