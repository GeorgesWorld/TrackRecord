export const wallTileSizes = [
  96, 128, 160, 200, 240, 300, 360, 440, 520,
] as const;

export type WallTileSize = (typeof wallTileSizes)[number];

export function isWallTileSize(value: unknown): value is WallTileSize {
  return (
    typeof value === "number" &&
    (wallTileSizes as readonly number[]).includes(value)
  );
}

export function nearestWallTileSize(value: number): WallTileSize {
  if (!Number.isFinite(value)) return 240;
  let closest: WallTileSize = wallTileSizes[0];
  let smallestDistance = Number.POSITIVE_INFINITY;

  for (const size of wallTileSizes) {
    const distance = Math.abs(size - value);
    if (distance < smallestDistance) {
      smallestDistance = distance;
      closest = size;
    }
  }

  return closest;
}

/** Roughly five columns on desktop, three on tablets and two on phones. */
export function defaultWallTileSize(viewportWidth: number): WallTileSize {
  const columns =
    viewportWidth < 640 ? 2 : viewportWidth < 1024 ? 3 : 5;
  return nearestWallTileSize(viewportWidth / columns);
}

export const pictureFrameGridOptions = [
  { value: "1x1", label: "1 × 1" },
  { value: "2x2", label: "2 × 2" },
  { value: "3x3", label: "3 × 3" },
  { value: "4x4", label: "4 × 4" },
  { value: "5x5", label: "5 × 5" },
  { value: "best", label: "Best fit" },
  { value: "borderless", label: "Borderless" },
] as const;

const PICTURE_FRAME_GAP = 2;
const PICTURE_FRAME_TARGET = 260;
const PICTURE_FRAME_MAX_COLUMNS = 8;
const PICTURE_FRAME_MAX_ROWS = 5;

const squarePictureFrameGrids = [
  "1x1",
  "2x2",
  "3x3",
  "4x4",
  "5x5",
] as const satisfies readonly PictureFrameGrid[];

export type PictureFrameGrid =
  (typeof pictureFrameGridOptions)[number]["value"];

export function isPictureFrameGrid(
  value: unknown,
): value is PictureFrameGrid {
  return (
    typeof value === "string" &&
    pictureFrameGridOptions.some((option) => option.value === value)
  );
}

export const pictureFrameIntervalOptions = [10, 20, 30, 60] as const;

export type PictureFrameInterval =
  (typeof pictureFrameIntervalOptions)[number];

export function isPictureFrameInterval(
  value: unknown,
): value is PictureFrameInterval {
  return (
    typeof value === "number" &&
    (pictureFrameIntervalOptions as readonly number[]).includes(value)
  );
}

export const PICTURE_FRAME_DEFAULT_INTERVAL: PictureFrameInterval = 20;
export const PICTURE_FRAME_DEFAULT_GRID: PictureFrameGrid = "best";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Best fit follows the viewport rather than the album count: square tiles of
 * roughly 260px, capped so a large screen does not turn the wall into dust.
 * Borderless mirrors the Record Wall: full-width columns and an extra row that
 * is partially cut off by the viewport.
 */
export function pictureFrameDimensions(
  grid: PictureFrameGrid,
  viewportWidth: number,
  viewportHeight: number,
  albumCount = Number.POSITIVE_INFINITY,
  wallTileSize = 240,
): { columns: number; rows: number; borderless: boolean } {
  if (grid === "borderless") {
    const columns = Math.max(
      1,
      Math.floor(
        (viewportWidth + PICTURE_FRAME_GAP) /
          (wallTileSize + PICTURE_FRAME_GAP),
      ),
    );
    const tile = Math.max(
      1,
      (viewportWidth - (columns - 1) * PICTURE_FRAME_GAP) / columns,
    );
    const rows =
      Math.floor(
        (viewportHeight + PICTURE_FRAME_GAP) / (tile + PICTURE_FRAME_GAP),
      ) + 1;
    return { columns, rows: Math.max(1, rows), borderless: true };
  }

  if (grid === "best") {
    let columns = clamp(
      Math.ceil(viewportWidth / PICTURE_FRAME_TARGET),
      1,
      PICTURE_FRAME_MAX_COLUMNS,
    );
    let rows = clamp(
      Math.ceil(viewportHeight / PICTURE_FRAME_TARGET),
      1,
      PICTURE_FRAME_MAX_ROWS,
    );

    while (columns * rows > albumCount) {
      if (columns >= rows && columns > 1) columns -= 1;
      else if (rows > 1) rows -= 1;
      else break;
    }

    return { columns, rows, borderless: false };
  }

  const size = Number.parseInt(grid, 10);
  return { columns: size, rows: size, borderless: false };
}

export function borderlessPictureFrameCells(
  viewportWidth: number,
  viewportHeight: number,
  wallTileSize: number,
): number {
  const dimensions = pictureFrameDimensions(
    "borderless",
    viewportWidth,
    viewportHeight,
    Number.POSITIVE_INFINITY,
    wallTileSize,
  );
  return dimensions.columns * dimensions.rows;
}

export function isPictureFrameGridSuitable(
  grid: PictureFrameGrid,
  albumCount: number,
  viewportWidth: number,
  viewportHeight: number,
  wallTileSize: number,
): boolean {
  if (albumCount < 1) return false;
  if (grid === "best") return true;
  if (grid === "borderless") {
    return (
      borderlessPictureFrameCells(
        viewportWidth,
        viewportHeight,
        wallTileSize,
      ) <= albumCount
    );
  }

  const size = Number.parseInt(grid, 10);
  return size * size <= albumCount;
}

/** Keeps a saved grid valid after a filter leaves fewer albums on screen. */
export function resolvePictureFrameGrid(
  grid: PictureFrameGrid,
  albumCount: number,
  viewportWidth: number,
  viewportHeight: number,
  wallTileSize: number,
): PictureFrameGrid {
  if (albumCount < 1) return "best";
  if (grid === "best") return "best";
  if (grid === "borderless") {
    return isPictureFrameGridSuitable(
      grid,
      albumCount,
      viewportWidth,
      viewportHeight,
      wallTileSize,
    )
      ? "borderless"
      : "best";
  }

  const size = Number.parseInt(grid, 10);
  if (size * size <= albumCount) return grid;

  const squares = Math.max(1, Math.min(5, Math.floor(Math.sqrt(albumCount))));
  return squarePictureFrameGrids[squares - 1] ?? "1x1";
}
