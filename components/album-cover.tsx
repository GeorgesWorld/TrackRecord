"use client";

import { useState } from "react";

import { coverInitials, coverShade } from "@/lib/cover-fallback";

type AlbumCoverProps = {
  src?: string | null;
  alt: string;
  title: string;
  className?: string;
};

export function AlbumCover({ src, alt, title, className = "" }: AlbumCoverProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const shade = coverShade(title);
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center ${className}`}
        style={{
          backgroundImage: `linear-gradient(135deg, hsl(0 0% ${shade}%), hsl(0 0% ${Math.max(10, shade - 12)}%))`,
        }}
      >
        <span className="font-display text-lg tracking-wide text-white/35">
          {coverInitials(title)}
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
