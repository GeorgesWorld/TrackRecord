"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { fetchTracklist } from "@/lib/actions/album";
import type { AlbumActionResult } from "@/lib/actions/album";
import type { Track } from "@/lib/musicbrainz/types";

type TracklistPanelProps = {
  albumId: string;
  tracklist: Track[];
  fetchedAt: string | null;
};

function formatLength(ms: number | null): string | null {
  if (!ms || ms <= 0) return null;
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function TracklistPanel({
  albumId,
  tracklist,
  fetchedAt,
}: TracklistPanelProps) {
  const router = useRouter();
  const [state, setState] = useState<AlbumActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const hasTracks = tracklist.length > 0;

  function handleFetch() {
    startTransition(async () => {
      const result = await fetchTracklist(albumId);
      setState(result);
      if (result.status === "saved") router.refresh();
    });
  }

  return (
    <section className="rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
          Tracklist
        </h2>
        <button
          type="button"
          onClick={handleFetch}
          disabled={pending}
          className="rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
        >
          {pending
            ? "Fetching…"
            : hasTracks
              ? "Refresh tracklist"
              : "Fetch tracklist"}
        </button>
      </div>

      {hasTracks ? (
        <ol className="mt-4 divide-y divide-line/50">
          {tracklist.map((track, index) => {
            const length = formatLength(track.length);

            return (
              <li
                key={`${track.position}-${track.title}-${index}`}
                className="flex items-baseline gap-3 py-2 text-sm"
              >
                <span className="w-6 shrink-0 text-right text-xs text-muted tabular-nums">
                  {track.position}
                </span>
                <span className="min-w-0 flex-1 truncate text-cream">
                  {track.title}
                </span>
                {length ? (
                  <span className="shrink-0 text-xs text-muted tabular-nums">
                    {length}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-3 max-w-xl text-xs leading-relaxed text-muted">
          Tracklists are fetched automatically when an album is tracked, but
          this can take a while. You can fetch this one now, or refresh it
          later. Having the tracklist suggests titles for your favourite
          tracks.
        </p>
      )}

      {fetchedAt ? (
        <p className="mt-3 text-[11px] text-muted/70">
          Last fetched {fetchedAt.slice(0, 10)}
        </p>
      ) : null}

      {state ? (
        <p
          className={`mt-2 text-xs ${
            state.status === "saved" ? "text-success" : "text-danger"
          }`}
        >
          {state.message}
        </p>
      ) : null}
    </section>
  );
}
