"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";

import { coverUrlAtSize } from "@/lib/covers";
import type { LibraryAlbum } from "@/lib/library";
import {
  pictureFrameDimensions,
  type PictureFrameGrid,
} from "@/lib/wall-options";

import { WallCover } from "./wall-cover";

const FLIP_MS = 700;

type Viewport = { width: number; height: number };

type CellHandle = {
  flip: () => void;
};

type PictureFrameCellProps = {
  initialAlbum: LibraryAlbum;
  initialNext: LibraryAlbum;
  tileSize: number;
  canFlip: boolean;
  highResolution: boolean;
  reducedMotion: boolean;
  pickNext: (current: LibraryAlbum) => LibraryAlbum;
  onOpen: (album: LibraryAlbum, trigger: HTMLButtonElement) => void;
  onCurrentChange?: (album: LibraryAlbum) => void;
};

function shuffleAlbums(albums: LibraryAlbum[]): LibraryAlbum[] {
  const list = [...albums];
  for (let index = list.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [list[index], list[swap]] = [list[swap], list[index]];
  }
  return list;
}

const PictureFrameCell = forwardRef<CellHandle, PictureFrameCellProps>(
  function PictureFrameCell(
    {
      initialAlbum,
      initialNext,
      tileSize,
      canFlip,
      highResolution,
      reducedMotion,
      pickNext,
      onOpen,
      onCurrentChange,
    },
    ref,
  ) {
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const timeoutRef = useRef<number | null>(null);
    const flippingRef = useRef(false);
    const [current, setCurrent] = useState(initialAlbum);
    const [next, setNext] = useState(initialNext);
    const [rotation, setRotation] = useState(0);
    const [animate, setAnimate] = useState(true);
    const [flipping, setFlipping] = useState(false);

    useEffect(() => {
      onCurrentChange?.(current);
    }, [current, onCurrentChange]);

    const coverSize: 500 | 1200 =
      highResolution || tileSize > 600 ? 1200 : 500;

    useEffect(() => {
      const src = coverUrlAtSize(next.coverUrl, coverSize);
      if (!src) return;
      const image = new Image();
      image.src = src;
    }, [coverSize, next.coverUrl]);

    useEffect(() => {
      return () => {
        if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      };
    }, []);

    const flip = useCallback(() => {
      if (!canFlip || flippingRef.current) return;

      if (reducedMotion) {
        const upcoming = next;
        setCurrent(upcoming);
        setNext(pickNext(upcoming));
        return;
      }

      flippingRef.current = true;
      setFlipping(true);
      setRotation(180);

      timeoutRef.current = window.setTimeout(() => {
        const upcoming = next;
        setCurrent(upcoming);
        setNext(pickNext(upcoming));
        setAnimate(false);
        setRotation(0);

        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            setAnimate(true);
            setFlipping(false);
            flippingRef.current = false;
          });
        });
      }, FLIP_MS);
    }, [canFlip, next, pickNext, reducedMotion]);

    useImperativeHandle(ref, () => ({ flip }), [flip]);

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
            <WallCover
              src={next.coverUrl}
              alt=""
              title={next.title}
              size={coverSize}
              eager
              className="size-full"
            />
          </div>
        </div>
      </div>
    );
  },
);

type RecordWallPictureFrameProps = {
  albums: LibraryAlbum[];
  viewport: Viewport;
  grid: PictureFrameGrid;
  interval: number;
  paused: boolean;
  reducedMotion: boolean;
  onOpenAlbum: (album: LibraryAlbum, trigger: HTMLButtonElement) => void;
};

export function RecordWallPictureFrame({
  albums,
  viewport,
  grid,
  interval,
  paused,
  reducedMotion,
  onOpenAlbum,
}: RecordWallPictureFrameProps) {
  const { columns, rows } = pictureFrameDimensions(
    grid,
    viewport.width,
    viewport.height,
  );
  const tileSize = Math.max(
    1,
    Math.floor(
      Math.min(viewport.width / columns, viewport.height / rows),
    ),
  );
  const count = columns * rows;
  const single = columns === 1 && rows === 1;

  const [singleAlbum, setSingleAlbum] = useState<LibraryAlbum | null>(
    albums[0] ?? null,
  );
  const singleCover = singleAlbum
    ? coverUrlAtSize(singleAlbum.coverUrl, 1200)
    : null;

  const cellRefs = useRef<Array<CellHandle | null>>([]);
  const lastFlippedRef = useRef(-1);
  const deckRef = useRef<LibraryAlbum[]>([]);
  const cursorRef = useRef(0);

  const pairs = useMemo(() => {
    const shuffled = shuffleAlbums(albums);
    return Array.from({ length: count }, (_, index) => {
      const current = shuffled[index % Math.max(1, shuffled.length)];
      const next =
        shuffled[(index + 1) % Math.max(1, shuffled.length)] ?? current;
      return { current, next };
    });
  }, [albums, count]);

  useEffect(() => {
    deckRef.current = shuffleAlbums(albums);
    cursorRef.current = 0;
  }, [albums, count]);

  const pickNext = useCallback(
    (current: LibraryAlbum): LibraryAlbum => {
      if (albums.length <= 1) return current;
      if (deckRef.current.length !== albums.length) {
        deckRef.current = shuffleAlbums(albums);
        cursorRef.current = 0;
      }

      const deck = deckRef.current;
      for (let attempt = 0; attempt < deck.length; attempt++) {
        const candidate = deck[cursorRef.current % deck.length];
        cursorRef.current++;
        if (candidate.albumId !== current.albumId) return candidate;
      }

      return current;
    },
    [albums],
  );

  useEffect(() => {
    if (paused || count < 1 || albums.length < 2) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;

      let index = Math.floor(Math.random() * count);
      if (count > 1 && index === lastFlippedRef.current) {
        index = (index + 1) % count;
      }
      lastFlippedRef.current = index;
      cellRefs.current[index]?.flip();
    }, interval * 1000);

    return () => window.clearInterval(timer);
  }, [albums.length, count, interval, paused]);

  const layoutKey = `${columns}x${rows}:${albums
    .map((album) => album.albumId)
    .join("|")}`;

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-ink">
      {single && singleCover ? (
        <>
          <div
            className="absolute inset-0 scale-110 bg-cover bg-center opacity-35 blur-3xl"
            style={{ backgroundImage: `url(${singleCover})` }}
            aria-hidden="true"
          />
          <div className="absolute inset-0 bg-ink/30" aria-hidden="true" />
        </>
      ) : null}

      <div
        key={layoutKey}
        className="relative grid"
        style={{
          gridTemplateColumns: `repeat(${columns}, ${tileSize}px)`,
          gridAutoRows: `${tileSize}px`,
          width: columns * tileSize,
          height: rows * tileSize,
        }}
      >
        {pairs.map((pair, index) => (
          <PictureFrameCell
            key={`${layoutKey}-${index}`}
            ref={(handle) => {
              cellRefs.current[index] = handle;
            }}
            initialAlbum={pair.current}
            initialNext={pair.next}
            tileSize={tileSize}
            canFlip={albums.length > 1}
            highResolution={single}
            reducedMotion={reducedMotion}
            pickNext={pickNext}
            onOpen={onOpenAlbum}
            onCurrentChange={single ? setSingleAlbum : undefined}
          />
        ))}
      </div>
    </div>
  );
}
