"use client";

import type { ReactNode } from "react";

type StarRatingProps = {
  value: string;
  onChange: (value: string) => void;
  islandDisabled?: boolean;
  actions?: ReactNode;
};

function StarIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="currentColor"
      className={className}
    >
      <path d="M12 2.6l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.16l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93L12 2.6z" />
    </svg>
  );
}

export function StarRating({
  value,
  onChange,
  islandDisabled = false,
  actions,
}: StarRatingProps) {
  const numeric = Number(value);
  const isHeart = numeric === 6;
  const isIsland = numeric === 7;
  const loved = isHeart || isIsland;
  // Heart and desert island both present as five stars.
  const starValue = loved
    ? 5
    : Number.isFinite(numeric) && numeric > 0 && numeric <= 5
      ? numeric
      : 0;
  const units = Math.round(starValue * 2);

  const label = isIsland
    ? "Desert Island Disk · Loved · 5 stars"
    : isHeart
      ? "Loved · 5 stars"
      : starValue > 0
        ? `${starValue} star${starValue === 1 ? "" : "s"}`
        : "Not rated";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-0.5" role="group" aria-label="Star rating">
          {[0, 1, 2, 3, 4].map((star) => {
            const fill = Math.max(0, Math.min(2, units - star * 2)) / 2;

            return (
              <div key={star} className="relative">
                <StarIcon className="size-7 text-line" />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: `${fill * 100}%` }}
                >
                  <StarIcon className="size-7 text-accent" />
                </div>
                <button
                  type="button"
                  aria-label={`${star + 0.5} stars`}
                  onClick={() => onChange(String((star * 2 + 1) / 2))}
                  className="absolute inset-y-0 left-0 w-1/2 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
                />
                <button
                  type="button"
                  aria-label={`${star + 1} stars`}
                  onClick={() => onChange(String(star + 1))}
                  className="absolute inset-y-0 right-0 w-1/2 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onChange(loved ? "" : "6")}
          aria-pressed={loved}
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
            loved
              ? "border-love/50 bg-love/10 text-love"
              : "border-line text-muted hover:text-cream"
          }`}
        >
          <span aria-hidden>♥</span>
          Loved
        </button>

        <button
          type="button"
          onClick={() => onChange(isIsland ? "" : "7")}
          disabled={islandDisabled && !isIsland}
          title={
            islandDisabled && !isIsland
              ? "You already have 5 Desert Island Disks"
              : "Desert Island Disk"
          }
          aria-pressed={isIsland}
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
            isIsland
              ? "border-island/50 bg-island/10 text-island"
              : islandDisabled
                ? "cursor-not-allowed border-line/60 text-muted/40"
                : "border-line text-muted hover:text-cream"
          }`}
        >
          <span aria-hidden>🏝</span>
          Desert Island Disk
        </button>

        {actions}

        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-xs text-muted underline-offset-4 hover:text-cream hover:underline"
          >
            Clear
          </button>
        ) : null}
      </div>

      <p className="mt-2 text-xs text-muted">{label}</p>
    </div>
  );
}
