import {
  displayStars,
  formatStars,
  isDesertIsland,
  isLoved,
  ratingAriaLabel,
  ratingNumber,
} from "@/lib/rating";

type RatingBadgeProps = {
  rating: string | null;
  className?: string;
  size?: "default" | "large" | "xl";
  tone?: "default" | "paper";
};

export function RatingBadge({
  rating,
  className = "",
  size = "default",
  tone = "default",
}: RatingBadgeProps) {
  if (ratingNumber(rating) === null) return null;

  const loved = isLoved(rating);
  const island = isDesertIsland(rating);
  const label = ratingAriaLabel(rating as string);
  const sizeClasses =
    size === "xl"
      ? "gap-2 px-3 py-1.5 text-2xl"
      : size === "large"
        ? "gap-1.5 px-2.5 py-1 text-base"
        : "gap-1 px-2 py-0.5 text-[11px]";
  const toneClasses =
    tone === "paper"
      ? "border-black/15 bg-black/[0.03]"
      : "border-line/80 bg-ink/75 backdrop-blur-sm";

  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex items-center rounded-full border ${toneClasses} ${sizeClasses} ${className}`}
    >
      <span
        className={`tracking-tight ${
          tone === "paper" ? "text-black/80" : "text-accent"
        }`}
      >
        {formatStars(displayStars(rating))}
      </span>
      {loved ? (
        <span className={tone === "paper" ? "text-[#b02a5b]" : "text-love"}>
          ♥
        </span>
      ) : null}
      {island ? (
        <span
          aria-hidden
          className={tone === "paper" ? "text-[#8a6400]" : "text-island"}
        >
          🏝
        </span>
      ) : null}
    </span>
  );
}
