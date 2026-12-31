"use client";

import { useEffect, useMemo, useState } from "react";

import { AlbumCover } from "@/components/album-cover";
import { LogAlbumButton } from "@/components/log-album-button";
import type {
  ArtistSearchResult,
  SearchAlbumResult,
} from "@/lib/musicbrainz/types";

type DiscographyState = {
  status: "loading" | "success" | "error";
  releases: SearchAlbumResult[];
  error?: string;
};

function typeLabel(type: string | null): string {
  if (type === "Album") return "Albums";
  if (type === "EP") return "EPs";
  if (type === "Single") return "Singles";
  return "Other releases";
}

export function ArtistDiscographyDialog({
  artist,
  onClose,
}: {
  artist: ArtistSearchResult;
  onClose: () => void;
}) {
  const [state, setState] = useState<DiscographyState>({
    status: "loading",
    releases: [],
  });

  useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/artists/${artist.mbid}`, { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as {
          releases?: SearchAlbumResult[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(
            data.error ?? "Could not load the discography. Try again in a moment.",
          );
        }
        return data;
      })
      .then((data) => {
        setState({ status: "success", releases: data.releases ?? [] });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          releases: [],
          error:
            cause instanceof Error
              ? cause.message
              : "Could not load the discography. Try again in a moment.",
        });
      });

    return () => controller.abort();
  }, [artist.mbid]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const groups = useMemo(() => {
    const grouped = new Map<string, SearchAlbumResult[]>();

    for (const release of state.releases) {
      const label = typeLabel(release.primaryType);
      const list = grouped.get(label) ?? [];
      list.push(release);
      grouped.set(label, list);
    }

    return [...grouped.entries()];
  }, [state.releases]);

  const displayType = artist.type === "Person" ? "Artist" : artist.type;
  const details = [displayType, artist.country, artist.disambiguation]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      role="presentation"
      onMouseDown={onClose}
    >
      <div className="absolute inset-0 bg-ink/75 backdrop-blur-sm" aria-hidden />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="artist-discography-title"
        className="relative z-10 flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl shadow-black/40"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line/70 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10px] font-medium tracking-[0.18em] text-accent uppercase">
              Artist discography
            </p>
            <h2
              id="artist-discography-title"
              className="mt-1 truncate font-display text-2xl text-cream"
            >
              {artist.name}
            </h2>
            {details ? (
              <p className="mt-1 truncate text-xs text-muted">{details}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            aria-label="Close discography"
            className="grid size-8 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-raised hover:text-cream focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span aria-hidden>✕</span>
          </button>
        </header>

        <div className="overflow-y-auto px-5 py-4">
          {state.status === "loading" ? (
            <p className="py-8 text-center text-sm text-muted">
              Loading {artist.name}’s discography…
            </p>
          ) : null}

          {state.status === "error" ? (
            <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              {state.error}
            </p>
          ) : null}

          {state.status === "success" && state.releases.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              No releases found for this artist.
            </p>
          ) : null}

          {state.status === "success" && groups.length > 0 ? (
            <div className="space-y-5">
              {groups.map(([label, releases]) => (
                <section key={label}>
                  <h3 className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
                    {label}
                    <span className="ml-2 text-[10px] font-normal tracking-normal text-muted/60 normal-case">
                      {releases.length}
                    </span>
                  </h3>
                  <ul className="space-y-1.5">
                    {releases.map((release) => (
                      <li
                        key={release.mbid}
                        className="flex items-center gap-3 rounded-xl border border-line bg-surface/60 p-2.5"
                      >
                        <AlbumCover
                          src={release.coverUrl}
                          alt={`${release.title} cover`}
                          title={release.title}
                          sizes="44px"
                          className="size-11 shrink-0 rounded-lg border border-line/60"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-cream">
                            {release.title}
                          </p>
                          <p className="truncate text-xs text-muted">
                            {[release.year ?? "Year unknown", release.primaryType]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <LogAlbumButton
                          mbid={release.mbid}
                          trackedAlbumId={release.trackedAlbumId}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
