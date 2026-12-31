"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";

import type { LibraryAlbum } from "@/lib/library";
import {
  defaultWallTileSize,
  nearestWallTileSize,
  wallTileSizes,
  type WallTileSize,
} from "@/lib/wall-options";

import { WallCover } from "./wall-cover";

const GAP = 2;
const PAN_STEP = 120;

type Viewport = { width: number; height: number };
type Point = { x: number; y: number };

type Metrics = {
  columns: number;
  rows: number;
  tileSize: number;
  contentWidth: number;
  contentHeight: number;
};

function getMetrics(
  count: number,
  targetTileSize: number,
  viewport: Viewport,
): Metrics {
  const columns = Math.max(
    1,
    Math.floor((viewport.width + GAP) / (targetTileSize + GAP)),
  );
  const rows = Math.max(1, Math.ceil(count / columns));
  // Fill the viewport width exactly; the zoom value is a target, not a promise
  // of an exact pixel size. This keeps the wall edge-to-edge at every zoom.
  const tileSize = Math.max(
    1,
    (viewport.width - (columns - 1) * GAP) / columns,
  );

  return {
    columns,
    rows,
    tileSize,
    contentWidth: viewport.width,
    contentHeight: rows * tileSize + (rows - 1) * GAP,
  };
}

function clampAxis(
  value: number,
  viewportSize: number,
  contentSize: number,
): number {
  if (contentSize <= viewportSize) {
    return (viewportSize - contentSize) / 2;
  }
  return Math.min(0, Math.max(viewportSize - contentSize, value));
}

function clampPan(
  pan: Point,
  metrics: Metrics,
  viewport: Viewport,
): Point {
  return {
    x: clampAxis(pan.x, viewport.width, metrics.contentWidth),
    y: clampAxis(pan.y, viewport.height, metrics.contentHeight),
  };
}

type RecordWallCanvasProps = {
  albums: LibraryAlbum[];
  tileSize: WallTileSize;
  viewport: Viewport;
  onTileSizeChange: (size: WallTileSize) => void;
  onOpenAlbum: (album: LibraryAlbum, trigger: HTMLButtonElement) => void;
  interactive: boolean;
};

export function RecordWallCanvas({
  albums,
  tileSize,
  viewport,
  onTileSizeChange,
  onOpenAlbum,
  interactive,
}: RecordWallCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });

  const viewportWidth = viewport.width;
  const viewportHeight = viewport.height;

  const metrics = useMemo(
    () =>
      getMetrics(albums.length, tileSize, {
        width: viewportWidth,
        height: viewportHeight,
      }),
    [albums.length, tileSize, viewportWidth, viewportHeight],
  );

  const displayedPan = clampPan(pan, metrics, viewport);
  const displayedPanRef = useRef(displayedPan);

  const applyZoom = useCallback(
    (nextSize: WallTileSize, anchorX: number, anchorY: number) => {
      if (nextSize === tileSize) return;

      const nextMetrics = getMetrics(albums.length, nextSize, viewport);
      const relativeX =
        metrics.contentWidth > 0
          ? (anchorX - displayedPanRef.current.x) / metrics.contentWidth
          : 0.5;
      const relativeY =
        metrics.contentHeight > 0
          ? (anchorY - displayedPanRef.current.y) / metrics.contentHeight
          : 0.5;
      const nextPan = clampPan(
        {
          x: anchorX - relativeX * nextMetrics.contentWidth,
          y: anchorY - relativeY * nextMetrics.contentHeight,
        },
        nextMetrics,
        viewport,
      );

      displayedPanRef.current = nextPan;
      setPan(nextPan);
      onTileSizeChange(nextSize);
    },
    [
      albums.length,
      displayedPanRef,
      metrics.contentHeight,
      metrics.contentWidth,
      onTileSizeChange,
      tileSize,
      viewport,
    ],
  );

  const zoomBy = useCallback(
    (delta: number) => {
      const index = wallTileSizes.indexOf(tileSize);
      const currentIndex = index === -1 ? 4 : index;
      const nextIndex = Math.min(
        wallTileSizes.length - 1,
        Math.max(0, currentIndex + delta),
      );
      const next = wallTileSizes[nextIndex];
      applyZoom(next, viewport.width / 2, viewport.height / 2);
    },
    [applyZoom, tileSize, viewport.height, viewport.width],
  );

  const panBy = useCallback(
    (dx: number, dy: number) => {
      const next = clampPan(
        {
          x: displayedPanRef.current.x + dx,
          y: displayedPanRef.current.y + dy,
        },
        metrics,
        viewport,
      );
      displayedPanRef.current = next;
      setPan(next);
    },
    [displayedPanRef, metrics, viewport],
  );

  const resetView = useCallback(() => {
    displayedPanRef.current = { x: 0, y: 0 };
    setPan({ x: 0, y: 0 });
    const next = defaultWallTileSize(viewport.width);
    if (next !== tileSize) onTileSizeChange(next);
  }, [displayedPanRef, onTileSizeChange, tileSize, viewport.width]);

  const controlsRef = useRef({ panBy, zoomBy, reset: resetView });
  const zoomByRef = useRef(zoomBy);
  const metricsRef = useRef(metrics);
  const viewportRef = useRef(viewport);
  const interactiveRef = useRef(interactive);

  useEffect(() => {
    controlsRef.current = { panBy, zoomBy, reset: resetView };
  });

  useEffect(() => {
    zoomByRef.current = zoomBy;
  });

  useEffect(() => {
    metricsRef.current = metrics;
  });

  useEffect(() => {
    viewportRef.current = viewport;
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    displayedPanRef.current = displayedPan;
  }, [displayedPan]);

  const pointersRef = useRef<Map<number, Point>>(new Map());
  const dragRef = useRef<{
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const pinchRef = useRef<{
    distance: number;
    tileSize: WallTileSize;
    midX: number;
    midY: number;
  } | null>(null);
  const didGestureRef = useRef(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    function handleWheel(event: WheelEvent) {
      if (!interactiveRef.current) return;
      event.preventDefault();

      if (event.ctrlKey || event.metaKey) {
        zoomByRef.current(event.deltaY > 0 ? -1 : 1);
        return;
      }

      const dx = event.shiftKey ? -event.deltaY : -event.deltaX;
      const dy = event.shiftKey ? 0 : -event.deltaY;
      const next = clampPan(
        {
          x: displayedPanRef.current.x + dx,
          y: displayedPanRef.current.y + dy,
        },
        metricsRef.current,
        viewportRef.current,
      );

      displayedPanRef.current = next;
      setPan(next);
    }

    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!interactiveRef.current) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;

      switch (event.key) {
        case "ArrowLeft":
        case "a":
        case "A":
          controlsRef.current.panBy(PAN_STEP, 0);
          event.preventDefault();
          break;
        case "ArrowRight":
        case "d":
        case "D":
          controlsRef.current.panBy(-PAN_STEP, 0);
          event.preventDefault();
          break;
        case "ArrowUp":
        case "w":
        case "W":
          controlsRef.current.panBy(0, PAN_STEP);
          event.preventDefault();
          break;
        case "ArrowDown":
        case "s":
        case "S":
          controlsRef.current.panBy(0, -PAN_STEP);
          event.preventDefault();
          break;
        case "+":
        case "=":
          controlsRef.current.zoomBy(1);
          event.preventDefault();
          break;
        case "-":
        case "_":
          controlsRef.current.zoomBy(-1);
          event.preventDefault();
          break;
        case "0":
          controlsRef.current.reset();
          event.preventDefault();
          break;
        default:
          break;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    didGestureRef.current = false;

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        panX: displayedPanRef.current.x,
        panY: displayedPanRef.current.y,
      };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const points = [...pointersRef.current.values()].slice(0, 2);
      const distance = Math.hypot(
        points[0].x - points[1].x,
        points[0].y - points[1].y,
      );
      pinchRef.current = {
        distance: Math.max(1, distance),
        tileSize,
        midX: (points[0].x + points[1].x) / 2,
        midY: (points[0].y + points[1].y) / 2,
      };
      dragRef.current = null;

      // Pinching is definitely not a tap; capture both pointers so the
      // gesture keeps working if a finger leaves the grid.
      for (const pointerId of pointersRef.current.keys()) {
        try {
          event.currentTarget.setPointerCapture?.(pointerId);
        } catch {
          // Synthetic events and already-released pointers can reject capture.
        }
      }
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const tracked = pointersRef.current.get(event.pointerId);
    if (!tracked) return;

    tracked.x = event.clientX;
    tracked.y = event.clientY;

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const points = [...pointersRef.current.values()].slice(0, 2);
      const distance = Math.max(
        1,
        Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y),
      );
      const midX = (points[0].x + points[1].x) / 2;
      const midY = (points[0].y + points[1].y) / 2;
      const pinch = pinchRef.current;

      const dx = midX - pinch.midX;
      const dy = midY - pinch.midY;
      if (dx !== 0 || dy !== 0) {
        const next = clampPan(
          {
            x: displayedPanRef.current.x + dx,
            y: displayedPanRef.current.y + dy,
          },
          metrics,
          viewport,
        );
        displayedPanRef.current = next;
        setPan(next);
      }

      const ratio = distance / pinch.distance;
      if (ratio > 1.12 || ratio < 0.88) {
        const target = nearestWallTileSize(pinch.tileSize * ratio);
        if (target !== tileSize) {
          applyZoom(target, midX, midY);
        }
        pinch.distance = distance;
        pinch.tileSize = target;
      }

      pinch.midX = midX;
      pinch.midY = midY;
      didGestureRef.current = true;
      return;
    }

    if (pointersRef.current.size === 1 && dragRef.current) {
      const dx = event.clientX - dragRef.current.startX;
      const dy = event.clientY - dragRef.current.startY;
      if (
        !didGestureRef.current &&
        (Math.abs(dx) > 3 || Math.abs(dy) > 3)
      ) {
        didGestureRef.current = true;
        // Capture only once movement proves this is a pan, not a click on
        // the album underneath. Capturing on pointerdown breaks the button.
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {
          // Synthetic events and already-released pointers can reject capture.
        }
      }
      const next = clampPan(
        {
          x: dragRef.current.panX + dx,
          y: dragRef.current.panY + dy,
        },
        metrics,
        viewport,
      );
      displayedPanRef.current = next;
      setPan(next);
    }
  }

  function handlePointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(event.pointerId);

    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (pointersRef.current.size === 1) {
      const [point] = [...pointersRef.current.values()];
      dragRef.current = {
        startX: point.x,
        startY: point.y,
        panX: displayedPanRef.current.x,
        panY: displayedPanRef.current.y,
      };
    } else if (pointersRef.current.size === 0) {
      dragRef.current = null;
    }

    // Leave the gesture flag set. A touch browser may deliver a delayed click
    // after pointerup; the next pointerdown clears it for the next tap.
  }

  function handleClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (!didGestureRef.current) return;

    // Keyboard activation has detail 0 and must still be able to open a
    // sleeve after the user has panned the wall.
    if (event.detail === 0) {
      didGestureRef.current = false;
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    didGestureRef.current = false;
  }

  if (viewportWidth === 0 || viewportHeight === 0) return null;

  const overscan = 1;
  const cellStride = metrics.tileSize + GAP;
  const firstColumn = Math.max(
    0,
    Math.floor(-displayedPan.x / cellStride) - overscan,
  );
  const lastColumn = Math.min(
    metrics.columns - 1,
    Math.ceil((viewportWidth - displayedPan.x) / cellStride) + overscan,
  );
  const firstRow = Math.max(
    0,
    Math.floor(-displayedPan.y / cellStride) - overscan,
  );
  const lastRow = Math.min(
    metrics.rows - 1,
    Math.ceil((viewportHeight - displayedPan.y) / cellStride) + overscan,
  );
  const visibleTiles: {
    album: LibraryAlbum;
    index: number;
    column: number;
    row: number;
  }[] = [];

  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const index = row * metrics.columns + column;
      const album = albums[index];
      if (album) visibleTiles.push({ album, index, column, row });
    }
  }

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 touch-none overflow-hidden overscroll-none select-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onClickCapture={handleClickCapture}
      aria-label="Album artwork wall"
      role="region"
    >
      <ul
        className="absolute top-0 left-0 m-0 grid list-none p-0"
        style={{
          width: metrics.contentWidth,
          height: metrics.contentHeight,
          gridTemplateColumns: `repeat(${metrics.columns}, ${metrics.tileSize}px)`,
          gridAutoRows: `${metrics.tileSize}px`,
          gap: GAP,
          transform: `translate3d(${displayedPan.x}px, ${displayedPan.y}px, 0)`,
        }}
      >
        {visibleTiles.map(({ album, index, column, row }) => (
          <li
            key={album.albumId}
            style={{
              gridColumnStart: column + 1,
              gridRowStart: row + 1,
            }}
            className="group relative overflow-hidden bg-surface"
          >
            <button
              type="button"
              aria-label={`Open ${album.title} by ${album.artist}`}
              className="block size-full focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
              onClick={(event) => {
                if (didGestureRef.current) return;
                onOpenAlbum(album, event.currentTarget);
              }}
            >
              <WallCover
                src={album.coverUrl}
                alt={`${album.title} cover`}
                title={album.title}
                size={metrics.tileSize >= 200 ? 500 : 250}
                sizes={`${Math.ceil(metrics.tileSize)}px`}
                eager={index < metrics.columns * 2}
                className="size-full transition-transform duration-300 group-hover:scale-[1.035] group-hover:brightness-105"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
