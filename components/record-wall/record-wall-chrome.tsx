"use client";

import Link from "next/link";

import {
  ExitFullscreenIcon,
  FrameIcon,
  FullscreenIcon,
  HelpIcon,
  PinIcon,
  SlidersIcon,
} from "./wall-icons";

type RecordWallChromeProps = {
  visible: boolean;
  albumCount: number;
  filterLabel: string;
  canFullscreen: boolean;
  fullscreen: boolean;
  showHandle: boolean;
  pictureFrameActive: boolean;
  filtersOpen: boolean;
  picturePanelOpen: boolean;
  userPinned: boolean;
  onReveal: () => void;
  onHoverChange: (hovering: boolean) => void;
  onTogglePin: () => void;
  onShowFilters: () => void;
  onShowPicture: () => void;
  onToggleFullscreen: () => void;
  onShowTutorial: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleChrome: () => void;
};

const iconButtonClasses =
  "grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none sm:size-9";

export function RecordWallChrome({
  visible,
  albumCount,
  filterLabel,
  canFullscreen,
  fullscreen,
  showHandle,
  pictureFrameActive,
  filtersOpen,
  picturePanelOpen,
  userPinned,
  onReveal,
  onHoverChange,
  onTogglePin,
  onShowFilters,
  onShowPicture,
  onToggleFullscreen,
  onShowTutorial,
  onZoomIn,
  onZoomOut,
  onToggleChrome,
}: RecordWallChromeProps) {
  return (
    <>
      {!visible ? (
        <div
          aria-hidden="true"
          className="fixed inset-x-0 bottom-0 z-10 h-10"
          onPointerEnter={onReveal}
        />
      ) : null}

      <div
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 transition-opacity duration-300 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        inert={!visible}
      >
        <div
          className={`flex justify-center bg-gradient-to-t from-ink/95 via-ink/70 to-transparent px-4 pt-16 sm:px-6 ${
            showHandle
              ? "pb-[max(2.75rem,calc(env(safe-area-inset-bottom)+2rem))]"
              : "pb-[max(1rem,env(safe-area-inset-bottom))]"
          }`}
        >
          <div
            className="pointer-events-auto flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-center gap-0.5 rounded-2xl border border-line/80 bg-surface/85 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl sm:rounded-full"
            onPointerEnter={() => onHoverChange(true)}
            onPointerLeave={() => onHoverChange(false)}
          >
            <Link
              href="/"
              aria-label="Back to My TrackRecord"
              className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-muted transition-colors hover:bg-surface-raised hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            >
              <span aria-hidden="true">←</span>
              <span className="hidden sm:inline">My TrackRecord</span>
            </Link>

            <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line/80" />

            <div className="hidden flex-col px-1 leading-tight xl:flex">
              <span className="text-[9px] font-medium tracking-[0.2em] text-muted/60 uppercase">
                Record Wall
              </span>
              <span className="text-[10px] text-cream">
                {albumCount} album{albumCount === 1 ? "" : "s"}
              </span>
            </div>
            <span
              aria-hidden="true"
              className="mx-0.5 hidden h-5 w-px bg-line/80 xl:block"
            />

            <button
              type="button"
              onClick={onShowFilters}
              aria-expanded={filtersOpen}
              aria-label="Filters and sorting"
              className={`flex items-center gap-2 rounded-full px-2.5 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                filtersOpen
                  ? "bg-accent/15 text-cream"
                  : "text-muted hover:bg-surface-raised hover:text-cream"
              }`}
            >
              <SlidersIcon className="size-4" />
              <span className="hidden sm:inline">Filters</span>
              <span className="hidden max-w-32 truncate text-muted/70 md:inline">
                · {filterLabel}
              </span>
            </button>

            <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line/80" />

            {!pictureFrameActive ? (
              <>
                <button
                  type="button"
                  onClick={onZoomOut}
                  aria-label="Smaller covers"
                  title="Smaller covers (−)"
                  className={iconButtonClasses}
                >
                  <span aria-hidden="true" className="text-lg leading-none">
                    −
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onZoomIn}
                  aria-label="Larger covers"
                  title="Larger covers (+)"
                  className={iconButtonClasses}
                >
                  <span aria-hidden="true" className="text-lg leading-none">
                    +
                  </span>
                </button>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-5 w-px bg-line/80"
                />
              </>
            ) : null}

            <button
              type="button"
              onClick={onShowPicture}
              aria-expanded={picturePanelOpen}
              aria-pressed={pictureFrameActive}
              aria-label="Picture Frame"
              title="Picture Frame (P)"
              className={`flex items-center gap-2 rounded-full px-2.5 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                pictureFrameActive || picturePanelOpen
                  ? "bg-accent/15 text-cream"
                  : "text-muted hover:bg-surface-raised hover:text-cream"
              }`}
            >
              <FrameIcon className="size-4" />
              <span className="hidden sm:inline">Picture Frame</span>
            </button>

            <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line/80" />

            {canFullscreen ? (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                aria-pressed={fullscreen}
                title={fullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
                className={iconButtonClasses}
              >
                {fullscreen ? (
                  <ExitFullscreenIcon className="size-4" />
                ) : (
                  <FullscreenIcon className="size-4" />
                )}
              </button>
            ) : null}

            <button
              type="button"
              onClick={onShowTutorial}
              aria-label="Show Record Wall tips"
              title="Tips (?)"
              className={iconButtonClasses}
            >
              <HelpIcon className="size-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePin}
              aria-pressed={userPinned}
              aria-label={userPinned ? "Unpin controls" : "Pin controls"}
              title={userPinned ? "Unpin controls" : "Pin controls visible"}
              className={`${iconButtonClasses} ${
                userPinned ? "bg-accent/15 text-cream" : ""
              }`}
            >
              <PinIcon className="size-4" filled={userPinned} />
            </button>
          </div>
        </div>
      </div>

      {showHandle ? (
        <button
          type="button"
          onClick={onToggleChrome}
          aria-label={visible ? "Hide controls" : "Show controls"}
          aria-expanded={visible}
          className="fixed bottom-[max(0.35rem,env(safe-area-inset-bottom))] left-1/2 z-20 -translate-x-1/2 rounded-full px-8 py-5"
        >
          <span className="block h-1 w-10 rounded-full bg-cream/40 backdrop-blur-sm" />
        </button>
      ) : null}
    </>
  );
}
