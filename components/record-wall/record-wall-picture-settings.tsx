"use client";

import {
  pictureFrameGridOptions,
  pictureFrameIntervalOptions,
  type PictureFrameGrid,
  type PictureFrameInterval,
} from "@/lib/wall-options";

import { CloseIcon, FrameIcon } from "./wall-icons";

type RecordWallPictureSettingsProps = {
  active: boolean;
  grid: PictureFrameGrid;
  interval: PictureFrameInterval;
  onGridChange: (grid: PictureFrameGrid) => void;
  onIntervalChange: (interval: PictureFrameInterval) => void;
  onToggle: () => void;
  onClose: () => void;
};

function activeClasses(value: boolean) {
  return value
    ? "border-accent/60 bg-accent/15 text-cream"
    : "border-line text-muted hover:border-line/80 hover:text-cream";
}

export function RecordWallPictureSettings({
  active,
  grid,
  interval,
  onGridChange,
  onIntervalChange,
  onToggle,
  onClose,
}: RecordWallPictureSettingsProps) {
  return (
    <div
      role="group"
      aria-label="Picture Frame settings"
      className="pointer-events-auto w-[min(92vw,32rem)] overflow-hidden rounded-2xl border border-line bg-surface/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div>
          <p className="text-[10px] font-medium tracking-[0.2em] text-muted/70 uppercase">
            Picture Frame
          </p>
          <p className="mt-0.5 max-w-xs text-xs leading-relaxed text-muted">
            A fixed, quiet wall. One cover turns over each interval.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Picture Frame settings"
          className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:border-line/80 hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          <CloseIcon className="size-3.5" />
        </button>
      </div>

      <div className="max-h-[min(60dvh,30rem)] space-y-4 overflow-y-auto overscroll-contain p-4">
        <button
          type="button"
          onClick={onToggle}
          className={`flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
            active
              ? "border-accent/60 bg-accent/15 text-cream"
              : "border-line bg-surface-raised/50 text-cream hover:border-accent/50"
          }`}
        >
          <FrameIcon className="size-4" />
          {active ? "Exit Picture Frame" : "Start Picture Frame"}
        </button>

        <div>
          <p className="mb-2 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
            Grid
          </p>
          <div className="flex flex-wrap gap-1.5">
            {pictureFrameGridOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => onGridChange(option.value)}
                aria-pressed={grid === option.value}
                className={`rounded-full border px-3 py-1 text-xs transition-colors ${activeClasses(
                  grid === option.value,
                )}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
            Change every
          </p>
          <div className="flex flex-wrap gap-1.5">
            {pictureFrameIntervalOptions.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => onIntervalChange(option)}
                aria-pressed={interval === option}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${activeClasses(
                  interval === option,
                )}`}
              >
                {option}s
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] leading-relaxed text-muted/70">
          Filters and sort apply to the picture frame too. Press P to toggle it
          without opening this panel.
        </p>
      </div>
    </div>
  );
}
