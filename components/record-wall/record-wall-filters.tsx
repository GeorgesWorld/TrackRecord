"use client";

import type { LibraryStats } from "@/lib/library";
import { defaultSortDirections } from "@/lib/library-options";
import type { WallFilterState } from "@/lib/library-filter";
import {
  sortOptions,
  viewLabels,
  viewPresets,
  wallDefaults,
} from "@/lib/library-presets";

import { CloseIcon } from "./wall-icons";

type RecordWallFiltersProps = {
  state: WallFilterState;
  stats: LibraryStats;
  onChange: (next: WallFilterState) => void;
  onClose: () => void;
};

const activeClasses = "border-accent/60 bg-accent/15 text-cream";
const idleClasses =
  "border-line text-muted hover:border-line/80 hover:text-cream";

export function RecordWallFilters({
  state,
  stats,
  onChange,
  onClose,
}: RecordWallFiltersProps) {
  const activePreset = viewPresets.find(
    (preset) =>
      state.view === preset.view &&
      (!preset.sort || state.sort === preset.sort),
  );

  function applyPreset(preset: (typeof viewPresets)[number]) {
    onChange({
      view: preset.view,
      sort: preset.sort ?? state.sort,
      direction: preset.sort
        ? defaultSortDirections[preset.sort]
        : state.direction,
    });
  }

  return (
    <div
      role="group"
      aria-label="Record Wall filters"
      className="pointer-events-auto w-[min(92vw,44rem)] overflow-hidden rounded-2xl border border-line bg-surface/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div>
          <p className="text-[10px] font-medium tracking-[0.2em] text-muted/70 uppercase">
            Filter & sort
          </p>
          <p className="mt-0.5 text-sm text-cream">
            {activePreset?.label ?? viewLabels[state.view]}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...wallDefaults })}
            className="rounded-md px-2 py-1.5 text-xs text-muted transition-colors hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="grid size-8 place-items-center rounded-full border border-line text-muted transition-colors hover:border-line/80 hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <CloseIcon className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="max-h-[min(60dvh,30rem)] space-y-4 overflow-y-auto overscroll-contain p-4">
        <div className="flex flex-wrap gap-2">
          {viewPresets.map((preset) => {
            const active =
              state.view === preset.view &&
              (!preset.sort || state.sort === preset.sort);

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? activeClasses : idleClasses
                }`}
              >
                {preset.label}
                <span
                  className={`ml-1.5 text-[10px] ${
                    active ? "text-accent" : "text-muted/60"
                  }`}
                >
                  {preset.count(stats)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-line/70 pt-3">
          <p className="mb-2 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
            Sort by
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sortOptions.map((option) => {
              const active = state.sort === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...state,
                      sort: option.value,
                      direction: defaultSortDirections[option.value],
                    })
                  }
                  aria-pressed={active}
                  className={`rounded-md px-2 py-1 text-xs transition-colors ${
                    active
                      ? "bg-accent/15 text-accent"
                      : "text-muted hover:text-cream"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-line/70 pt-3">
          <p className="mb-2 text-[10px] font-medium tracking-[0.16em] text-muted/70 uppercase">
            Direction
          </p>
          <div className="flex gap-1.5">
            {(["asc", "desc"] as const).map((direction) => {
              const active = state.direction === direction;
              return (
                <button
                  key={direction}
                  type="button"
                  onClick={() => onChange({ ...state, direction })}
                  aria-pressed={active}
                  className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                    active
                      ? "bg-accent/15 text-accent"
                      : "text-muted hover:text-cream"
                  }`}
                >
                  {direction === "asc" ? "↑ Asc" : "↓ Desc"}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
