import { AlbumCover } from "@/components/album-cover";
import type { CoverSize } from "@/lib/covers";

type WallCoverProps = {
  src: string | null;
  alt: string;
  title: string;
  size: CoverSize;
  className?: string;
  sizes?: string;
  eager?: boolean;
};

export function WallCover({
  src,
  alt,
  title,
  size,
  className = "",
  sizes,
  eager = false,
}: WallCoverProps) {
  return (
    <AlbumCover
      src={src}
      alt={alt}
      title={title}
      className={className}
      sizes={sizes ?? `${size}px`}
      eager={eager}
    />
  );
}
