import {
  isPictureFrameGrid,
  isPictureFrameInterval,
  isWallTileSize,
  PICTURE_FRAME_DEFAULT_GRID,
  PICTURE_FRAME_DEFAULT_INTERVAL,
  type PictureFrameGrid,
  type PictureFrameInterval,
  type WallTileSize,
} from "@/lib/wall-options";

const STORAGE_KEY = "tr-wall-prefs";

export type WallPreferences = {
  tileSize?: WallTileSize;
  pictureFrameGrid: PictureFrameGrid;
  pictureFrameInterval: PictureFrameInterval;
  chromePinned: boolean;
  tutorialSeen: boolean;
};

type StoredPreferences = {
  tileSize?: unknown;
  pictureFrameGrid?: unknown;
  pictureFrameInterval?: unknown;
  chromePinned?: unknown;
  tutorialSeen?: unknown;
};

function readStored(): StoredPreferences {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as StoredPreferences)
      : {};
  } catch {
    return {};
  }
}

export function getWallPreferences(): WallPreferences {
  const stored = readStored();

  return {
    tileSize: isWallTileSize(stored.tileSize) ? stored.tileSize : undefined,
    pictureFrameGrid: isPictureFrameGrid(stored.pictureFrameGrid)
      ? stored.pictureFrameGrid
      : PICTURE_FRAME_DEFAULT_GRID,
    pictureFrameInterval: isPictureFrameInterval(stored.pictureFrameInterval)
      ? stored.pictureFrameInterval
      : PICTURE_FRAME_DEFAULT_INTERVAL,
    chromePinned: stored.chromePinned === true,
    tutorialSeen: stored.tutorialSeen === true,
  };
}

export function saveWallPreferences(
  patch: Partial<Omit<WallPreferences, "tutorialSeen">> & {
    tutorialSeen?: boolean;
  },
): void {
  if (typeof window === "undefined") return;

  try {
    const current = readStored();
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...current, ...patch }),
    );
  } catch {
    // Preferences are a nicety; private browsing can refuse storage.
  }
}
