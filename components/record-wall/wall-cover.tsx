"use client";

import { useMemo, useState } from "react";

import { coverInitials, coverShade } from "@/lib/cover-fallback";
import { coverCandidates, type CoverSize } from "@/lib/covers";

type CoverImageProps = {
  candidates: string[];
  alt: string;
  title: string;
  className: string;
  eager: boolean;
};

function CoverImage({
  candidates,
  alt,
  title,
  className,
  eager,
}: CoverImageProps) {
  const [candidateIndex, setCandidateIndex] = useState(0);
  const current = candidates[candidateIndex];

  if (!current) {
    const shade = coverShade(title);
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center [container-type:size] ${className}`}
        style={{
          backgroundImage: `linear-gradient(135deg, hsl(0 0% ${shade}%), hsl(0 0% ${Math.max(10, shade - 12)}%))`,
        }}
      >
        <span
          className="font-display tracking-wide text-white/35"
          style={{ fontSize: "clamp(1rem, 14cqw, 6rem)" }}
        >
          {coverInitials(title)}
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={current}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      onError={() => setCandidateIndex((value) => value + 1)}
      className={`object-cover ${className}`}
    />
  );
}

type WallCoverProps = {
  src: string | null;
  alt: string;
  title: string;
  size: CoverSize;
  className?: string;
  eager?: boolean;
};

export function WallCover({
  src,
  alt,
  title,
  size,
  className = "",
  eager = false,
}: WallCoverProps) {
  const candidates = useMemo(
    () => coverCandidates(src, size),
    [src, size],
  );

  return (
    <CoverImage
      key={`${src ?? "none"}:${size}`}
      candidates={candidates}
      alt={alt}
      title={title}
      className={className}
      eager={eager}
    />
  );
}
