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
  size?: "default" | "large";
};

export function RatingBadge({
  rating,
  className = "",
  size = "default",
}: RatingBadgeProps) {
  if (ratingNumber(rating) === null) return null;

  const loved = isLoved(rating);
  const island = isDesertIsland(rating);
  const label = ratingAriaLabel(rating as string);
  const sizeClasses =
    size === "large"
      ? "gap-1.5 px-2.5 py-1 text-base"
      : "gap-1 px-2 py-0.5 text-[11px]";

  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex items-center rounded-full border border-line/80 bg-ink/75 backdrop-blur-sm ${sizeClasses} ${className}`}
    >
      <span className="tracking-tight text-accent">
        {formatStars(displayStars(rating))}
      </span>
      {loved ? <span className="text-love">♥</span> : null}
      {island ? <span aria-hidden className="text-island">🏝</span> : null}
    </span>
  );
}
