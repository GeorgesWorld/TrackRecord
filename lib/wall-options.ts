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
] as const;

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
 */
export function pictureFrameDimensions(
  grid: PictureFrameGrid,
  viewportWidth: number,
  viewportHeight: number,
): { columns: number; rows: number } {
  if (grid === "best") {
    return {
      columns: clamp(Math.ceil(viewportWidth / 260), 1, 8),
      rows: clamp(Math.ceil(viewportHeight / 260), 1, 5),
    };
  }

  const size = Number.parseInt(grid, 10);
  return { columns: size, rows: size };
}
