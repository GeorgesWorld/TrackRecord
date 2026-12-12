"use client";

import Link from "next/link";

import {
  FrameIcon,
  FullscreenIcon,
  HelpIcon,
  ExitFullscreenIcon,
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
  onShowFilters: () => void;
  onShowPicture: () => void;
  onToggleFullscreen: () => void;
  onShowTutorial: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleChrome: () => void;
  onPin: (pinned: boolean) => void;
};

const iconButtonClasses =
  "grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none";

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
  onShowFilters,
  onShowPicture,
  onToggleFullscreen,
  onShowTutorial,
  onZoomIn,
  onZoomOut,
  onToggleChrome,
  onPin,
}: RecordWallChromeProps) {
  return (
    <>
      <div
        className={`pointer-events-none fixed inset-0 z-30 transition-opacity duration-300 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        inert={!visible}
      >
        <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-ink/95 via-ink/70 to-transparent px-4 pb-14 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
          <div
            className="pointer-events-auto flex items-start justify-between gap-4"
            onPointerEnter={() => onPin(true)}
            onPointerLeave={() => onPin(false)}
          >
            <Link
              href="/"
              className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-line/80 bg-surface/70 px-3 py-1.5 text-xs text-muted backdrop-blur-md transition-colors hover:border-accent/50 hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            >
              <span aria-hidden="true">←</span>
              <span className="hidden sm:inline">My TrackRecord</span>
              <span className="sm:hidden">Back</span>
            </Link>

            <div className="pointer-events-none min-w-0 text-center">
              <p className="text-[9px] font-medium tracking-[0.24em] text-muted/70 uppercase">
                Record Wall
              </p>
              <p className="text-xs text-cream">
                {albumCount} album{albumCount === 1 ? "" : "s"}
              </p>
            </div>

            <div className="pointer-events-auto flex items-center gap-1">
              {canFullscreen ? (
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  aria-pressed={fullscreen}
                  title={fullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
                  className={`${iconButtonClasses} border border-line/80 bg-surface/70 backdrop-blur-md`}
                >
                  {fullscreen ? (
                    <ExitFullscreenIcon className="size-4" />
                  ) : (
                    <FullscreenIcon className="size-4" />
                  )}
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div
          className={`absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-ink/95 via-ink/70 to-transparent px-4 pt-14 sm:px-6 ${
            showHandle
              ? "pb-[max(2.75rem,calc(env(safe-area-inset-bottom)+2rem))]"
              : "pb-[max(1rem,env(safe-area-inset-bottom))]"
          }`}
        >
          <div
            className="pointer-events-auto flex items-center gap-1 rounded-full border border-line/80 bg-surface/85 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl"
            onPointerEnter={() => onPin(true)}
            onPointerLeave={() => onPin(false)}
          >
            <button
              type="button"
              onClick={onShowFilters}
              aria-expanded={filtersOpen}
              aria-label="Filters and sorting"
              className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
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
              className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                pictureFrameActive || picturePanelOpen
                  ? "bg-accent/15 text-cream"
                  : "text-muted hover:bg-surface-raised hover:text-cream"
              }`}
            >
              <FrameIcon className="size-4" />
              <span className="hidden sm:inline">Picture Frame</span>
            </button>

            <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line/80" />

            <button
              type="button"
              onClick={onShowTutorial}
              aria-label="Show Record Wall tips"
              title="Tips (?)"
              className={iconButtonClasses}
            >
              <HelpIcon className="size-4" />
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
