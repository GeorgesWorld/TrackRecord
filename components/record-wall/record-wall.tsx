"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";

import type {
  LibraryAlbum,
  LibrarySort,
  LibraryStats,
  LibraryView,
} from "@/lib/library";
import {
  applyWallFilters,
  type WallFilterState,
} from "@/lib/library-filter";
import {
  defaultSortDirections,
  type LibrarySortDirection,
} from "@/lib/library-options";
import {
  viewLabels,
  viewPresets,
  wallDefaults,
} from "@/lib/library-presets";
import {
  defaultWallTileSize,
  PICTURE_FRAME_DEFAULT_GRID,
  PICTURE_FRAME_DEFAULT_INTERVAL,
  wallTileSizes,
  type PictureFrameGrid,
  type PictureFrameInterval,
  type WallTileSize,
} from "@/lib/wall-options";
import {
  getWallPreferences,
  saveWallPreferences,
} from "@/lib/wall-preferences";

import { RecordWallCanvas } from "./record-wall-canvas";
import { RecordWallChrome } from "./record-wall-chrome";
import { RecordWallDetail } from "./record-wall-detail";
import { RecordWallFilters } from "./record-wall-filters";
import { RecordWallPictureFrame } from "./record-wall-picture-frame";
import { RecordWallPictureSettings } from "./record-wall-picture-settings";
import { RecordWallTutorial } from "./record-wall-tutorial";
import { useElementSize } from "./use-element-size";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

type RecordWallProps = {
  albums: LibraryAlbum[];
  stats: LibraryStats;
  initialView: LibraryView;
  initialSort: LibrarySort;
  initialDirection: LibrarySortDirection;
};

type DetailState = {
  album: LibraryAlbum;
  rect: DOMRect;
  trigger: HTMLButtonElement;
};

type ActivePanel = "filters" | "picture" | null;

function subscribeToNothing() {
  return () => {};
}

function getFullscreenSupport(): boolean {
  return (
    typeof document !== "undefined" &&
    typeof document.documentElement.requestFullscreen === "function"
  );
}

function getServerFullscreenSupport(): boolean {
  return false;
}

function buildWallHref(state: WallFilterState): string {
  const params = new URLSearchParams();

  if (state.view !== wallDefaults.view) params.set("view", state.view);
  if (state.sort !== wallDefaults.sort) params.set("sort", state.sort);
  if (state.direction !== defaultSortDirections[state.sort]) {
    params.set("dir", state.direction);
  }

  const query = params.toString();
  return query ? `/wall?${query}` : "/wall";
}

export function RecordWall({
  albums,
  stats,
  initialView,
  initialSort,
  initialDirection,
}: RecordWallProps) {
  const { ref: rootRef, size: viewport } = useElementSize<HTMLElement>();
  const reducedMotion = usePrefersReducedMotion();

  const [filter, setFilter] = useState<WallFilterState>({
    view: initialView,
    sort: initialSort,
    direction: initialDirection,
  });
  const [tileSize, setTileSize] = useState<WallTileSize>(240);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [chromePinned, setChromePinned] = useState(false);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [pictureFrameActive, setPictureFrameActive] = useState(false);
  const [pictureGrid, setPictureGrid] = useState<PictureFrameGrid>(
    PICTURE_FRAME_DEFAULT_GRID,
  );
  const [pictureInterval, setPictureInterval] = useState<PictureFrameInterval>(
    PICTURE_FRAME_DEFAULT_INTERVAL,
  );
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const canFullscreen = useSyncExternalStore(
    subscribeToNothing,
    getFullscreenSupport,
    getServerFullscreenSupport,
  );

  const filteredAlbums = useMemo(
    () => applyWallFilters(albums, filter),
    [albums, filter],
  );
  const filterKey = `${filter.view}:${filter.sort}:${filter.direction}`;

  const activePreset = viewPresets.find(
    (preset) =>
      filter.view === preset.view &&
      (!preset.sort || filter.sort === preset.sort),
  );
  const filterLabel = activePreset?.label ?? viewLabels[filter.view];

  const hideTimerRef = useRef<number | null>(null);
  const chromePinnedRef = useRef(false);
  const activePanelRef = useRef(false);
  const detailRef = useRef(false);
  const tutorialRef = useRef(false);

  useEffect(() => {
    chromePinnedRef.current = chromePinned;
  }, [chromePinned]);

  useEffect(() => {
    activePanelRef.current = activePanel !== null;
  }, [activePanel]);

  useEffect(() => {
    detailRef.current = detail !== null;
  }, [detail]);

  useEffect(() => {
    tutorialRef.current = tutorialOpen;
  }, [tutorialOpen]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealChrome = useCallback(() => {
    if (detailRef.current || tutorialRef.current) return;
    setChromeVisible(true);
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      if (
        !chromePinnedRef.current &&
        !activePanelRef.current &&
        !detailRef.current &&
        !tutorialRef.current
      ) {
        setChromeVisible(false);
      }
    }, 2600);
  }, [clearHideTimer]);

  const hideChrome = useCallback(() => {
    clearHideTimer();
    setChromeVisible(false);
    setChromePinned(false);
  }, [clearHideTimer]);

  /* eslint-disable react-hooks/set-state-in-effect -- device-local preferences are external state read after hydration */
  useEffect(() => {
    const preferences = getWallPreferences();
    setTileSize(
      preferences.tileSize ?? defaultWallTileSize(window.innerWidth),
    );
    setPictureGrid(preferences.pictureFrameGrid);
    setPictureInterval(preferences.pictureFrameInterval);
    setIsTouch(
      window.matchMedia("(hover: none)").matches ||
        navigator.maxTouchPoints > 0,
    );

    if (!preferences.tutorialSeen && stats.total > 0) {
      setTutorialOpen(true);
    }
  }, [stats.total]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const previousRoot = root.style.overflow;
    const previousBody = body.style.overflow;
    root.style.overflow = "hidden";
    body.style.overflow = "hidden";

    return () => {
      root.style.overflow = previousRoot;
      body.style.overflow = previousBody;
    };
  }, []);

  useEffect(() => {
    function handleFullscreenChange() {
      setFullscreen(Boolean(document.fullscreenElement));
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    return () => clearHideTimer();
  }, [clearHideTimer]);

  const handleTileSizeChange = useCallback((size: WallTileSize) => {
    setTileSize(size);
    saveWallPreferences({ tileSize: size });
  }, []);

  const handleFilterChange = useCallback((next: WallFilterState) => {
    setFilter(next);
    window.history.replaceState(null, "", buildWallHref(next));
  }, []);

  const handlePin = useCallback(
    (pinned: boolean) => {
      setChromePinned(pinned);
      chromePinnedRef.current = pinned;
      if (pinned) {
        clearHideTimer();
      } else {
        revealChrome();
      }
    },
    [clearHideTimer, revealChrome],
  );

  const handleShowFilters = useCallback(() => {
    const next = activePanel === "filters" ? null : "filters";
    setActivePanel(next);
    setChromeVisible(true);
    setChromePinned(next !== null);
    chromePinnedRef.current = next !== null;
    activePanelRef.current = next !== null;
    if (next === null) revealChrome();
    else clearHideTimer();
  }, [activePanel, clearHideTimer, revealChrome]);

  const handleShowPicturePanel = useCallback(() => {
    const next = activePanel === "picture" ? null : "picture";
    setActivePanel(next);
    setChromeVisible(true);
    setChromePinned(next !== null);
    chromePinnedRef.current = next !== null;
    activePanelRef.current = next !== null;
    if (next === null) revealChrome();
    else clearHideTimer();
  }, [activePanel, clearHideTimer, revealChrome]);

  const closePanel = useCallback(() => {
    setActivePanel(null);
    setChromePinned(false);
    setChromeVisible(true);
    chromePinnedRef.current = false;
    activePanelRef.current = false;
    revealChrome();
  }, [revealChrome]);

  const togglePictureFrame = useCallback(() => {
    setPictureFrameActive((active) => !active);
    setActivePanel(null);
    hideChrome();
  }, [hideChrome]);

  const handlePictureGridChange = useCallback((grid: PictureFrameGrid) => {
    setPictureGrid(grid);
    saveWallPreferences({ pictureFrameGrid: grid });
  }, []);

  const handlePictureIntervalChange = useCallback(
    (interval: PictureFrameInterval) => {
      setPictureInterval(interval);
      saveWallPreferences({ pictureFrameInterval: interval });
    },
    [],
  );

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen can be denied by the browser or unsupported on iOS.
    }
  }, []);

  const openAlbum = useCallback(
    (album: LibraryAlbum, trigger: HTMLButtonElement) => {
      setDetail({
        album,
        rect: trigger.getBoundingClientRect(),
        trigger,
      });
      setActivePanel(null);
      hideChrome();
    },
    [hideChrome],
  );

  const closeDetail = useCallback(() => {
    const trigger = detail?.trigger;
    setDetail(null);
    if (trigger) {
      window.requestAnimationFrame(() => {
        trigger.focus({ preventScroll: true });
      });
    }
  }, [detail]);

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
    saveWallPreferences({ tutorialSeen: true });
    window.setTimeout(() => revealChrome(), 0);
  }, [revealChrome]);

  const showTutorial = useCallback(() => {
    setTutorialOpen(true);
    setActivePanel(null);
    hideChrome();
  }, [hideChrome]);

  const handleToggleChrome = useCallback(() => {
    const next = !chromeVisible;
    setChromeVisible(next);
    setChromePinned(next);
    chromePinnedRef.current = next;
    if (next) clearHideTimer();
  }, [chromeVisible, clearHideTimer]);

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return;
    revealChrome();
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (detailRef.current || tutorialRef.current) return;

      revealChrome();

      switch (event.key) {
        case "f":
        case "F":
          event.preventDefault();
          void toggleFullscreen();
          break;
        case "p":
        case "P":
          event.preventDefault();
          togglePictureFrame();
          break;
        case "?":
          event.preventDefault();
          showTutorial();
          break;
        case "Escape":
          if (activePanelRef.current) {
            event.preventDefault();
            closePanel();
          } else if (pictureFrameActive) {
            event.preventDefault();
            setPictureFrameActive(false);
            hideChrome();
          } else {
            setChromeVisible(false);
            setChromePinned(false);
            chromePinnedRef.current = false;
            clearHideTimer();
          }
          break;
        default:
          break;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    clearHideTimer,
    closePanel,
    hideChrome,
    pictureFrameActive,
    revealChrome,
    showTutorial,
    toggleFullscreen,
    togglePictureFrame,
  ]);

  const emptyLibrary = stats.total === 0;
  const emptyFilter = !emptyLibrary && filteredAlbums.length === 0;
  const contentInert = detail !== null || tutorialOpen;

  return (
    <main
      ref={rootRef}
      aria-label="Record Wall"
      className="fixed inset-0 overflow-hidden overscroll-none bg-ink text-cream"
      onPointerMove={handlePointerMove}
    >
      <div className="absolute inset-0" inert={contentInert}>
        {emptyLibrary ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="w-full max-w-sm rounded-2xl border border-line bg-surface/85 p-6 text-center shadow-2xl backdrop-blur">
              <p className="font-display text-2xl">Nothing on the wall yet</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Track your first record to start building the wall.
              </p>
              <Link
                href="/search"
                className="mt-5 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90"
              >
                Track a Record
              </Link>
              <p className="mt-4 text-xs text-muted">
                <Link
                  href="/"
                  className="underline-offset-4 transition-colors hover:text-cream hover:underline"
                >
                  Back to My TrackRecord
                </Link>
              </p>
            </div>
          </div>
        ) : (
          <>
            {pictureFrameActive && filteredAlbums.length > 0 ? (
              <RecordWallPictureFrame
                key={`${filterKey}:${pictureGrid}`}
                albums={filteredAlbums}
                viewport={viewport}
                grid={pictureGrid}
                interval={pictureInterval}
                paused={detail !== null || tutorialOpen}
                reducedMotion={reducedMotion}
                onOpenAlbum={openAlbum}
              />
            ) : filteredAlbums.length > 0 ? (
              <RecordWallCanvas
                key={filterKey}
                albums={filteredAlbums}
                tileSize={tileSize}
                viewport={viewport}
                onTileSizeChange={handleTileSizeChange}
                onOpenAlbum={openAlbum}
                interactive={!contentInert}
              />
            ) : null}

            {emptyFilter ? (
              <div className="absolute inset-0 flex items-center justify-center p-6">
                <div className="w-full max-w-sm rounded-2xl border border-line bg-surface/85 p-6 text-center shadow-2xl backdrop-blur">
                  <p className="font-display text-2xl">
                    No albums in this view
                  </p>
                  <p className="mt-2 text-sm text-muted">
                    Try another filter, or show the whole wall.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      handleFilterChange({
                        view: "all",
                        sort: "az",
                        direction: "asc",
                      })
                    }
                    className="mt-5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90"
                  >
                    Show everything
                  </button>
                </div>
              </div>
            ) : null}

            <RecordWallChrome
              visible={chromeVisible && !contentInert}
              albumCount={filteredAlbums.length}
              filterLabel={filterLabel}
              canFullscreen={canFullscreen}
              fullscreen={fullscreen}
              showHandle={isTouch}
              pictureFrameActive={pictureFrameActive}
              filtersOpen={activePanel === "filters"}
              picturePanelOpen={activePanel === "picture"}
              onShowFilters={handleShowFilters}
              onShowPicture={handleShowPicturePanel}
              onToggleFullscreen={() => void toggleFullscreen()}
              onShowTutorial={showTutorial}
              onZoomIn={() =>
                handleTileSizeChange(
                  nextTileSize(tileSize, 1),
                )
              }
              onZoomOut={() =>
                handleTileSizeChange(
                  nextTileSize(tileSize, -1),
                )
              }
              onToggleChrome={handleToggleChrome}
              onPin={handlePin}
            />

            {activePanel === "filters" ? (
              <div className="pointer-events-none fixed inset-x-0 bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+6rem))] z-40 flex justify-center px-4">
                <RecordWallFilters
                  state={filter}
                  stats={stats}
                  onChange={handleFilterChange}
                  onClose={closePanel}
                />
              </div>
            ) : null}

            {activePanel === "picture" ? (
              <div className="pointer-events-none fixed inset-x-0 bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+6rem))] z-40 flex justify-center px-4">
                <RecordWallPictureSettings
                  active={pictureFrameActive}
                  grid={pictureGrid}
                  interval={pictureInterval}
                  onGridChange={handlePictureGridChange}
                  onIntervalChange={handlePictureIntervalChange}
                  onToggle={togglePictureFrame}
                  onClose={closePanel}
                />
              </div>
            ) : null}
          </>
        )}
      </div>

      {detail ? (
        <RecordWallDetail
          album={detail.album}
          originRect={detail.rect}
          viewport={viewport}
          reducedMotion={reducedMotion}
          onClose={closeDetail}
        />
      ) : null}

      {tutorialOpen ? (
        <RecordWallTutorial
          isTouch={isTouch}
          reducedMotion={reducedMotion}
          onClose={closeTutorial}
        />
      ) : null}
    </main>
  );
}

function nextTileSize(current: WallTileSize, delta: number): WallTileSize {
  const currentIndex = wallTileSizes.indexOf(current);
  const index = currentIndex === -1 ? 4 : currentIndex;
  return wallTileSizes[
    Math.min(wallTileSizes.length - 1, Math.max(0, index + delta))
  ];
}
