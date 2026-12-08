"use client";

import { useState } from "react";

type AlbumCoverProps = {
  src?: string | null;
  alt: string;
  title: string;
  className?: string;
};

function hash(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index++) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function initials(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function AlbumCover({ src, alt, title, className = "" }: AlbumCoverProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const shade = 20 + (hash(title) % 18);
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
          {initials(title)}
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
