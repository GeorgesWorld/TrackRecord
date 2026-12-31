"use client";

import { useId, useState } from "react";

import { AlbumCover } from "@/components/album-cover";
import { LogAlbumButton } from "@/components/log-album-button";
import type { AlbumSearchResult } from "@/lib/musicbrainz/types";

const EXCLUDED_SECONDARY_TYPES = new Set([
  "Live",
  "Compilation",
  "Remix",
  "DJ-mix",
  "Mixtape/Street",
  "Demo",
  "Interview",
  "Audiobook",
  "Spokenword",
]);

function isFullLengthAlbum(release: AlbumSearchResult): boolean {
  return (
    release.primaryType === "Album" &&
    !(release.secondaryTypes ?? []).some((type) =>
      EXCLUDED_SECONDARY_TYPES.has(type),
    )
  );
}

type State = {
  status: "idle" | "loading" | "success" | "error";
  releases: AlbumSearchResult[];
  error?: string;
};

export function ArtistMissingAlbums({
  artistMbid,
  artistName,
  trackedMbids,
}: {
  artistMbid: string;
  artistName: string;
  trackedMbids: string[];
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({
    status: "idle",
    releases: [],
  });

  const tracked = new Set(trackedMbids);

  function toggle() {
    const next = !open;
    setOpen(next);

    if (!next || state.status !== "idle") return;

    setState({ status: "loading", releases: [] });
    fetch(`/api/artists/${artistMbid}`)
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as {
          releases?: AlbumSearchResult[];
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
        setState({
          status: "error",
          releases: [],
          error:
            cause instanceof Error
              ? cause.message
              : "Could not load the discography. Try again in a moment.",
        });
      });
  }

  const missing =
    state.status === "success"
      ? state.releases
          .filter(
            (release) =>
              isFullLengthAlbum(release) && !tracked.has(release.mbid),
          )
          .sort(
            (left, right) =>
              (right.year ?? 0) - (left.year ?? 0) ||
              left.title.localeCompare(right.title),
          )
      : [];

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-surface/40">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-surface-raised/40"
      >
        <div className="min-w-0">
          <p className="text-sm text-cream">
            More albums by {artistName} not in your TrackRecord
          </p>
          {state.status === "success" ? (
            <p className="mt-0.5 text-xs text-muted">
              {missing.length} album{missing.length === 1 ? "" : "s"}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 rounded-md border border-line px-2.5 py-1.5 text-xs text-muted">
          {open ? "Hide ▴" : "Show ▾"}
        </span>
      </button>

      {open ? (
        <div id={panelId} className="border-t border-line/70 px-4 py-3">
          {state.status === "loading" ? (
            <p className="py-4 text-sm text-muted">
              Loading albums from MusicBrainz…
            </p>
          ) : null}

          {state.status === "error" ? (
            <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              {state.error}
            </p>
          ) : null}

          {state.status === "success" && missing.length === 0 ? (
            <p className="py-2 text-sm text-muted">
              Every full-length album here is already in your TrackRecord.
            </p>
          ) : null}

          {missing.length > 0 ? (
            <ul className="space-y-1.5">
              {missing.map((release) => (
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
                      {release.year ?? "Year unknown"}
                      {release.primaryType ? ` · ${release.primaryType}` : ""}
                    </p>
                  </div>
                  <LogAlbumButton mbid={release.mbid} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
