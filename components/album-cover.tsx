"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { coverInitials, coverShade } from "@/lib/cover-fallback";
import { coverImageLoader } from "@/lib/covers";

type AlbumCoverProps = {
  src?: string | null;
  alt: string;
  title: string;
  className?: string;
  sizes?: string;
  eager?: boolean;
};

export function AlbumCover({
  src,
  alt,
  title,
  className = "",
  sizes = "100vw",
  eager = false,
}: AlbumCoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(eager);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [spinnerSrc, setSpinnerSrc] = useState<string | null>(null);

  useEffect(() => {
    if (eager || !src || !containerRef.current) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = window.requestAnimationFrame(() => setInView(true));
      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [eager, src]);

  useEffect(() => {
    if (!src || loadedSrc === src || failedSrc === src) return;
    const timer = window.setTimeout(() => setSpinnerSrc(src), 140);
    return () => window.clearTimeout(timer);
  }, [failedSrc, loadedSrc, src]);

  const failed = Boolean(src) && failedSrc === src;
  const isFallback = !src || failed;
  const loaded = Boolean(src) && loadedSrc === src;
  const showSpinner =
    !isFallback && !loaded && spinnerSrc === src && inView;
  const shade = coverShade(title);

  return (
    <div
      ref={containerRef}
      role={isFallback ? "img" : undefined}
      aria-label={isFallback ? alt : undefined}
      className={`relative overflow-hidden ${className}`}
      style={{
        backgroundImage: `linear-gradient(135deg, hsl(0 0% ${shade}%), hsl(0 0% ${Math.max(10, shade - 12)}%))`,
      }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-lg tracking-wide text-white/35"
      >
        {coverInitials(title)}
      </span>

      {!isFallback && inView ? (
        <Image
          fill
          loader={coverImageLoader}
          src={src}
          alt={alt}
          sizes={sizes}
          loading={eager ? "eager" : "lazy"}
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          className={`object-cover transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      ) : null}

      {showSpinner ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 m-auto size-5 animate-spin rounded-full border-2 border-white/25 border-t-white/80"
        />
      ) : null}
    </div>
  );
}
