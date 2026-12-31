"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { coverProxyUrl, coverUrlAtSize } from "@/lib/covers";
import type { LibraryAlbum } from "@/lib/library";
import {
  pictureFrameDimensions,
  type PictureFrameGrid,
  type WallTileSize,
} from "@/lib/wall-options";

import { WallCover } from "./wall-cover";

const FLIP_MS = 700;
const BORDERLESS_GAP = 2;

type Viewport = { width: number; height: number };

type PictureFrameCellProps = {
  current: LibraryAlbum;
  next: LibraryAlbum | null;
  flipping: boolean;
  tileSize: number;
  coverSize: 500 | 1200;
  reducedMotion: boolean;
  onOpen: (album: LibraryAlbum, trigger: HTMLButtonElement) => void;
  onFlipComplete: () => void;
};

function PictureFrameCell({
  current,
  next,
  flipping,
  tileSize,
  coverSize,
  reducedMotion,
  onOpen,
  onFlipComplete,
}: PictureFrameCellProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const completeRef = useRef(onFlipComplete);
  const [rotation, setRotation] = useState(0);
  const [animate, setAnimate] = useState(true);

  useEffect(() => {
    completeRef.current = onFlipComplete;
  }, [onFlipComplete]);

  /* eslint-disable react-hooks/set-state-in-effect -- the flip is driven by a parent signal and resets between frames */
  useEffect(() => {
    if (!flipping || !next) return;

    if (reducedMotion) {
      completeRef.current();
      return;
    }

    setAnimate(true);
    setRotation(180);
    const timer = window.setTimeout(() => {
      completeRef.current();
    }, FLIP_MS);

    return () => window.clearTimeout(timer);
  }, [flipping, next, reducedMotion]);

  // Once the parent commits the new album, reset the physical card back to the
  // front face without animating. The visible image is identical to the back.
  useLayoutEffect(() => {
    if (flipping) return;
    setAnimate(false);
    setRotation(0);
    const frame = window.requestAnimationFrame(() => setAnimate(true));
    return () => window.cancelAnimationFrame(frame);
  }, [current.albumId, flipping]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return (
    <div
      className="relative bg-surface"
      style={{ width: tileSize, height: tileSize, perspective: "1400px" }}
    >
      <div
        className="relative size-full"
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateY(${rotation}deg)`,
          transition: animate
            ? `transform ${FLIP_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`
            : "none",
        }}
      >
        <button
          ref={buttonRef}
          type="button"
          disabled={flipping}
          aria-label={`Open ${current.title} by ${current.artist}`}
          onClick={() => {
            if (buttonRef.current) onOpen(current, buttonRef.current);
          }}
          className="absolute inset-0 block overflow-hidden bg-surface focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent [backface-visibility:hidden]"
        >
          <WallCover
            src={current.coverUrl}
            alt={`${current.title} cover`}
            title={current.title}
            size={coverSize}
            eager
            className="size-full"
          />
        </button>

        <div
          className="pointer-events-none absolute inset-0 overflow-hidden bg-surface [backface-visibility:hidden]"
          style={{ transform: "rotateY(180deg)" }}
          aria-hidden="true"
        >
          {next ? (
            <WallCover
              src={next.coverUrl}
              alt=""
              title={next.title}
              size={coverSize}
              eager
              className="size-full"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function shuffleAlbums(albums: LibraryAlbum[]): LibraryAlbum[] {
  const list = [...albums];
  for (let index = list.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [list[index], list[swap]] = [list[swap], list[index]];
  }
  return list;
}

function preloadCover(
  album: LibraryAlbum,
  coverSize: 500 | 1200,
  onReady: () => void,
): void {
  const src = coverUrlAtSize(album.coverUrl, coverSize);
  if (!src) {
    onReady();
    return;
  }

  const image = new Image();
  let done = false;
  function ready() {
    if (done) return;
    done = true;
    onReady();
  }

  image.onload = ready;
  image.onerror = ready;
  image.src = src;
  window.setTimeout(ready, 800);
}

type PictureFrameGridProps = {
  albums: LibraryAlbum[];
  columns: number;
  rows: number;
  tileSize: number;
  borderless: boolean;
  single: boolean;
  interval: number;
  paused: boolean;
  reducedMotion: boolean;
  onOpenAlbum: (album: LibraryAlbum, trigger: HTMLButtonElement) => void;
};

function PictureFrameGrid({
  albums,
  columns,
  rows,
  tileSize,
  borderless,
  single,
  interval,
  paused,
  reducedMotion,
  onOpenAlbum,
}: PictureFrameGridProps) {
  const cellCount = columns * rows;
  const gap = borderless ? BORDERLESS_GAP : 0;
  const canRotate = albums.length > 1 && cellCount < albums.length;
  const coverSize: 500 | 1200 =
    single || tileSize > 600 ? 1200 : 500;

  const [state, setState] = useState(() => {
    const shuffled = shuffleAlbums(albums);
    return {
      cells: shuffled.slice(0, cellCount),
      deck: shuffled.slice(cellCount),
    };
  });
  const [flip, setFlip] = useState<{
    index: number;
    next: LibraryAlbum;
  } | null>(null);

  const stateRef = useRef(state);
  const lastIndexRef = useRef(-1);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const handleFlipComplete = useCallback(
    (index: number, next: LibraryAlbum) => {
      setState((current) => ({
        ...current,
        cells: current.cells.map((cell, cellIndex) =>
          cellIndex === index ? next : cell,
        ),
      }));
      setFlip(null);
    },
    [],
  );

  useEffect(() => {
    if (paused || !canRotate) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;

      const current = stateRef.current;
      if (current.deck.length === 0) return;

      let index = Math.floor(Math.random() * cellCount);
      if (cellCount > 1 && index === lastIndexRef.current) {
        index = (index + 1) % cellCount;
      }
      lastIndexRef.current = index;

      const next = current.deck[0];
      preloadCover(next, coverSize, () => {
        setState((previous) => {
          if (previous.deck.length === 0) return previous;
          return {
            ...previous,
            deck: [...previous.deck.slice(1), previous.cells[index]],
          };
        });
        setFlip({ index, next });
      });
    }, interval * 1000);

    return () => window.clearInterval(timer);
  }, [canRotate, cellCount, coverSize, interval, paused]);

  const singleCover =
    single && state.cells[0]
      ? coverUrlAtSize(state.cells[0].coverUrl, 1200)
      : null;

  return (
    <>
      {singleCover ? (
        <>
          <div
            className="absolute inset-0 scale-110 bg-cover bg-center opacity-35 blur-3xl"
            style={{
              backgroundImage: `url(${coverProxyUrl(singleCover, 1280)})`,
            }}
            aria-hidden="true"
          />
          <div className="absolute inset-0 bg-ink/30" aria-hidden="true" />
        </>
      ) : null}

      <div
        className="relative grid"
        style={{
          gridTemplateColumns: `repeat(${columns}, ${tileSize}px)`,
          gridAutoRows: `${tileSize}px`,
          width: columns * tileSize + (columns - 1) * gap,
          height: rows * tileSize + (rows - 1) * gap,
          gap,
        }}
      >
        {state.cells.map((album, index) => (
          <PictureFrameCell
            key={index}
            current={album}
            next={flip?.index === index ? flip.next : null}
            flipping={flip?.index === index}
            tileSize={tileSize}
            coverSize={coverSize}
            reducedMotion={reducedMotion}
            onOpen={onOpenAlbum}
            onFlipComplete={() =>
              handleFlipComplete(index, flip?.next ?? album)
            }
          />
        ))}
      </div>
    </>
  );
}

type RecordWallPictureFrameProps = {
  albums: LibraryAlbum[];
  viewport: Viewport;
  grid: PictureFrameGrid;
  wallTileSize: WallTileSize;
  interval: number;
  paused: boolean;
  reducedMotion: boolean;
  onOpenAlbum: (album: LibraryAlbum, trigger: HTMLButtonElement) => void;
};

export function RecordWallPictureFrame({
  albums,
  viewport,
  grid,
  wallTileSize,
  interval,
  paused,
  reducedMotion,
  onOpenAlbum,
}: RecordWallPictureFrameProps) {
  const { columns, rows, borderless } = pictureFrameDimensions(
    grid,
    viewport.width,
    viewport.height,
    albums.length,
    wallTileSize,
  );
  const tileSize = borderless
    ? Math.max(
        1,
        (viewport.width - (columns - 1) * BORDERLESS_GAP) / columns,
      )
    : Math.max(
        1,
        Math.floor(
          Math.min(viewport.width / columns, viewport.height / rows),
        ),
      );
  const single = !borderless && columns === 1 && rows === 1;

  const layoutKey = `${grid}:${columns}x${rows}:${Math.round(tileSize)}:${albums
    .map((album) => album.albumId)
    .join("|")}`;

  return (
    <div
      className={`absolute inset-0 overflow-hidden bg-ink ${
        borderless ? "" : "flex items-center justify-center"
      }`}
    >
      <PictureFrameGrid
        key={layoutKey}
        albums={albums}
        columns={columns}
        rows={rows}
        tileSize={tileSize}
        borderless={borderless}
        single={single}
        interval={interval}
        paused={paused}
        reducedMotion={reducedMotion}
        onOpenAlbum={onOpenAlbum}
      />
    </div>
  );
}
