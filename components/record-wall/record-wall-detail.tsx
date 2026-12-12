"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { fetchTracklist } from "@/lib/actions/album";
import {
  getWallAlbumDetail,
  type WallAlbumDetail,
} from "@/lib/actions/wall";
import { collectionLabel } from "@/lib/collection";
import { hashString } from "@/lib/cover-fallback";
import { coverUrlAtSize } from "@/lib/covers";
import { formatDateOnly, formatShortDate } from "@/lib/dates";
import type { LibraryAlbum } from "@/lib/library";
import type { Track } from "@/lib/musicbrainz/types";
import {
  displayStars,
  formatStars,
  isDesertIsland,
  isLoved,
} from "@/lib/rating";

import { useFocusTrap } from "./use-focus-trap";
import { WallCover } from "./wall-cover";
import { CloseIcon } from "./wall-icons";

type RecordWallDetailProps = {
  album: LibraryAlbum;
  originRect: DOMRect;
  viewport: { width: number; height: number };
  reducedMotion: boolean;
  onClose: () => void;
};

function formatLength(ms: number | null): string | null {
  if (!ms || ms <= 0) return null;
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function PaperChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-black/15 px-2 py-0.5 text-[10px] tracking-[0.04em] text-black/65">
      {children}
    </span>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[10px] font-semibold tracking-[0.24em] text-black/45 uppercase">
      {children}
    </h3>
  );
}

export function RecordWallDetail({
  album,
  originRect,
  viewport,
  reducedMotion,
  onClose,
}: RecordWallDetailProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [stage, setStage] = useState<"initial" | "open" | "closing">(
    "initial",
  );
  const [detail, setDetail] = useState<WallAlbumDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [tracklist, setTracklist] = useState<Track[]>([]);
  const [tracklistError, setTracklistError] = useState<string | null>(null);
  const [fetchingTracklist, setFetchingTracklist] = useState(false);

  const finalRect = useMemo(() => {
    const isMobile = viewport.width < 640;
    const finalWidth = isMobile
      ? Math.max(280, viewport.width - 24)
      : Math.min(viewport.width * 0.9, viewport.height * 0.88, 760);
    const finalHeight = isMobile
      ? Math.min(viewport.height - 56, 860)
      : finalWidth;

    return {
      left: (viewport.width - finalWidth) / 2,
      top: (viewport.height - finalHeight) / 2,
      width: finalWidth,
      height: finalHeight,
    };
  }, [viewport.height, viewport.width]);

  const barcode = useMemo(() => {
    const source = `${album.albumId}:${album.mbid}`;
    return Array.from({ length: 34 }, (_, index) => {
      const value = hashString(`${source}:${index}`);
      return {
        width: 1 + (value % 3),
        height: 55 + (value % 45),
      };
    });
  }, [album.albumId, album.mbid]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setStage("open"));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let cancelled = false;

    getWallAlbumDetail(album.albumId)
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          setDetailError("This album is no longer in your TrackRecord.");
          return;
        }
        setDetail(result);
        setTracklist(result.tracklist);
      })
      .catch(() => {
        if (!cancelled) {
          setDetailError("Could not load this sleeve. Try again.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [album.albumId]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  function requestClose() {
    if (stage === "closing") return;
    setStage("closing");
    closeTimerRef.current = window.setTimeout(
      onClose,
      reducedMotion ? 0 : 620,
    );
  }

  useFocusTrap(true, dialogRef, requestClose, closeButtonRef);

  async function handleFetchTracklist() {
    if (fetchingTracklist) return;
    setFetchingTracklist(true);
    setTracklistError(null);

    try {
      const result = await fetchTracklist(album.albumId);
      if (result.status === "saved" && result.tracks) {
        setTracklist(result.tracks);
      } else {
        setTracklistError(result.message);
      }
    } catch {
      setTracklistError("Could not fetch the tracklist. Try again shortly.");
    } finally {
      setFetchingTracklist(false);
    }
  }

  const title = detail?.title ?? album.title;
  const artist = detail?.artist ?? album.artist;
  const year = detail?.year ?? album.year;
  const primaryType = detail?.primaryType ?? album.primaryType;
  const rating = detail?.rating ?? album.rating;
  const status = detail?.status ?? album.status;
  const review = detail?.review ?? null;
  const listenedOn = detail?.listenedOn ?? album.listenedOn;
  const ratedAt = detail?.ratedAt ?? album.ratedAt;
  const collectionStatus =
    detail?.collectionStatus ?? album.collectionStatus;
  const genres = detail?.genres ?? album.genres;
  const tags = detail?.tags ?? [];
  const favouriteTracks = detail?.favouriteTracks ?? [];

  const duration = reducedMotion ? 0 : 620;
  const cardStyle =
    stage === "initial" || stage === "closing"
      ? {
          left: originRect.left,
          top: originRect.top,
          width: originRect.width,
          height: originRect.height,
        }
      : finalRect;

  const transition = reducedMotion
    ? "none"
    : `left ${duration}ms cubic-bezier(0.2, 0.8, 0.2, 1), top ${duration}ms cubic-bezier(0.2, 0.8, 0.2, 1), width ${duration}ms cubic-bezier(0.2, 0.8, 0.2, 1), height ${duration}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;

  return createPortal(
    <div className="fixed inset-0 z-40">
      <div
        aria-hidden="true"
        onClick={requestClose}
        className={`absolute inset-0 bg-black/55 backdrop-blur-md transition-opacity ${
          stage === "open" ? "opacity-100" : "opacity-0"
        }`}
        style={{ transitionDuration: reducedMotion ? "0ms" : "420ms" }}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wall-detail-title"
        className="fixed z-50"
        style={{ ...cardStyle, transition }}
      >
        <div className="size-full" style={{ perspective: "1800px" }}>
          <div
            className="relative size-full"
            style={{
              transformStyle: "preserve-3d",
              transform: `rotateY(${stage === "open" ? 180 : 0}deg)`,
              transition: reducedMotion
                ? "none"
                : `transform ${duration}ms cubic-bezier(0.2, 0.8, 0.2, 1)`,
            }}
          >
            <div className="absolute inset-0 overflow-hidden rounded-xl bg-surface shadow-2xl [backface-visibility:hidden]">
              <WallCover
                src={coverUrlAtSize(album.coverUrl, 1200)}
                alt={`${album.title} cover`}
                title={album.title}
                size={1200}
                eager
                className="size-full"
              />
            </div>

            <div
              className="record-sleeve-paper absolute inset-0 flex flex-col overflow-hidden rounded-xl shadow-2xl [backface-visibility:hidden]"
              style={{ transform: "rotateY(180deg)" }}
            >
              <header className="flex shrink-0 items-start justify-between gap-4 border-b border-black/15 px-5 py-4 sm:px-7 sm:py-5">
                <div className="min-w-0">
                  <p className="text-[9px] font-semibold tracking-[0.28em] text-black/45 uppercase">
                    TrackRecord · Back Cover
                  </p>
                  <h2
                    id="wall-detail-title"
                    className="mt-1 font-display text-xl leading-tight sm:text-2xl"
                  >
                    {title}
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-black/60 sm:text-sm">
                    {artist}
                    {year ? ` · ${year}` : ""}
                    {primaryType ? ` · ${primaryType}` : ""}
                  </p>
                </div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={requestClose}
                  aria-label="Close album sleeve"
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-black/15 text-black/60 transition-colors hover:border-black/30 hover:bg-black/5 hover:text-black focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:outline-none"
                >
                  <CloseIcon className="size-4" />
                </button>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-5">
                {detailError ? (
                  <div className="flex h-full items-center justify-center">
                    <p className="max-w-xs text-center text-sm text-black/60">
                      {detailError}
                    </p>
                  </div>
                ) : !detail ? (
                  <div className="space-y-3" aria-label="Loading sleeve">
                    <div className="h-3 w-24 animate-pulse rounded bg-black/10" />
                    <div className="h-3 w-full animate-pulse rounded bg-black/10" />
                    <div className="h-3 w-5/6 animate-pulse rounded bg-black/10" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-black/10" />
                  </div>
                ) : (
                  <div className="grid gap-6 sm:grid-cols-[1.05fr_0.95fr] sm:gap-7">
                    <section className="min-w-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <SectionLabel>Tracklist</SectionLabel>
                        {tracklist.length > 0 ? (
                          <span className="text-[10px] text-black/40">
                            {tracklist.length} tracks
                          </span>
                        ) : null}
                      </div>

                      {tracklist.length > 0 ? (
                        <ol className="mt-3 divide-y divide-black/10">
                          {tracklist.map((track, index) => {
                            const length = formatLength(track.length);
                            return (
                              <li
                                key={`${track.position}-${track.title}-${index}`}
                                className="flex items-baseline gap-3 py-1.5 text-sm"
                              >
                                <span className="w-6 shrink-0 text-right text-[11px] text-black/40 tabular-nums">
                                  {track.position}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-black/80">
                                  {track.title}
                                </span>
                                {length ? (
                                  <span className="shrink-0 text-[11px] text-black/40 tabular-nums">
                                    {length}
                                  </span>
                                ) : null}
                              </li>
                            );
                          })}
                        </ol>
                      ) : (
                        <div className="mt-3">
                          <p className="text-sm leading-relaxed text-black/60">
                            Tracklists are fetched on demand and cached for next
                            time.
                          </p>
                          <button
                            type="button"
                            onClick={handleFetchTracklist}
                            disabled={fetchingTracklist}
                            className="mt-3 rounded-md border border-black/20 px-3 py-1.5 text-xs font-medium text-black/70 transition-colors hover:border-black/40 hover:bg-black/5 disabled:opacity-50"
                          >
                            {fetchingTracklist
                              ? "Fetching…"
                              : "Fetch tracklist"}
                          </button>
                          {tracklistError ? (
                            <p className="mt-2 text-xs text-[#9a2f2f]">
                              {tracklistError}
                            </p>
                          ) : null}
                        </div>
                      )}
                    </section>

                    <section className="min-w-0 space-y-4">
                      <div>
                        <SectionLabel>TrackRecord</SectionLabel>
                        <div className="mt-2 space-y-1.5 text-sm text-black/70">
                          {status === "want" ? (
                            <p className="text-[11px] font-semibold tracking-[0.16em] text-black/50 uppercase">
                              Listen Later
                            </p>
                          ) : rating ? (
                            <p className="flex flex-wrap items-center gap-2">
                              <span className="text-base tracking-tight text-black/80">
                                {formatStars(displayStars(rating))}
                              </span>
                              {isDesertIsland(rating) ? (
                                <span className="text-xs text-[#866100]">
                                  🏝 Desert Island Disk
                                </span>
                              ) : isLoved(rating) ? (
                                <span className="text-xs text-[#b02a5b]">
                                  ♥ Loved
                                </span>
                              ) : null}
                            </p>
                          ) : null}

                          {listenedOn ? (
                            <p className="text-xs text-black/55">
                              Listened {formatDateOnly(listenedOn)}
                            </p>
                          ) : null}
                          {ratedAt ? (
                            <p className="text-xs text-black/55">
                              Rated {formatShortDate(ratedAt)}
                            </p>
                          ) : null}
                          {collectionLabel(collectionStatus) ? (
                            <p className="text-xs text-black/55">
                              {collectionLabel(collectionStatus)}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {review ? (
                        <div>
                          <SectionLabel>Notes</SectionLabel>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-black/70">
                            {review}
                          </p>
                        </div>
                      ) : null}

                      {favouriteTracks.length > 0 ? (
                        <div>
                          <SectionLabel>Favourite tracks</SectionLabel>
                          <ul className="mt-2 space-y-1 text-sm text-black/70">
                            {favouriteTracks.map((track, index) => (
                              <li key={`${track.title}-${index}`}>
                                {track.title}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {genres.length > 0 || tags.length > 0 ? (
                        <div>
                          <SectionLabel>Genres & tags</SectionLabel>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {genres.map((genre) => (
                              <PaperChip key={`genre-${genre}`}>
                                {genre}
                              </PaperChip>
                            ))}
                            {tags.map((tag) => (
                              <PaperChip key={`tag-${tag}`}>
                                #{tag}
                              </PaperChip>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs">
                        <Link
                          href={`/album/${album.albumId}`}
                          className="font-medium text-black/70 underline-offset-4 transition-colors hover:text-black hover:underline"
                        >
                          Open album page
                        </Link>
                        <a
                          href={`https://musicbrainz.org/release-group/${album.mbid}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-black/50 underline-offset-4 transition-colors hover:text-black hover:underline"
                        >
                          MusicBrainz ↗
                        </a>
                      </div>
                    </section>
                  </div>
                )}
              </div>

              <footer className="flex shrink-0 items-end justify-between gap-4 border-t border-black/15 px-5 py-3 sm:px-7">
                <div className="flex items-end gap-2" aria-hidden="true">
                  <div className="flex h-8 items-end gap-[1px]">
                    {barcode.map((bar, index) => (
                      <span
                        key={index}
                        className="bg-black/70"
                        style={{
                          width: `${bar.width}px`,
                          height: `${bar.height}%`,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-[8px] tracking-[0.22em] text-black/40 uppercase">
                  TR-{album.albumId.slice(0, 8).toUpperCase()}
                </p>
              </footer>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
