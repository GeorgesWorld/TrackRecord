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
};

export function RatingBadge({ rating, className = "" }: RatingBadgeProps) {
  if (ratingNumber(rating) === null) return null;

  const loved = isLoved(rating);
  const island = isDesertIsland(rating);
  const label = ratingAriaLabel(rating as string);

  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex items-center gap-1 rounded-full border border-line/80 bg-ink/75 px-2 py-0.5 text-[11px] backdrop-blur-sm ${className}`}
    >
      <span className="tracking-tight text-accent">
        {formatStars(displayStars(rating))}
      </span>
      {loved ? <span className="text-love">♥</span> : null}
      {island ? <span aria-hidden className="text-island">🏝</span> : null}
    </span>
  );
}
