"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { AlbumCover } from "@/components/album-cover";
import { LogAlbumButton } from "@/components/log-album-button";
import { dismissSuggestion } from "@/lib/actions/discovery";
import type { DiscoveryAlbum } from "@/lib/discovery";

export function SuggestionRow({ album }: { album: DiscoveryAlbum }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();

  function hide() {
    startTransition(async () => {
      await dismissSuggestion(album.mbid);
      setHidden(true);
      router.refresh();
    });
  }

  if (hidden) return null;

  return (
    <li
      className={`flex items-center gap-4 rounded-xl border border-line bg-surface/60 p-3 transition-colors hover:border-line/80 hover:bg-surface-raised/60 ${
        pending ? "opacity-50" : ""
      }`}
    >
      <AlbumCover
        src={album.coverUrl}
        alt={`${album.title} cover`}
        title={album.title}
        sizes="56px"
        className="size-14 shrink-0 rounded-lg border border-line/60"
      />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-cream">
          {album.title}
        </p>
        <p className="truncate text-sm text-muted">
          {album.artist || "Unknown artist"}
        </p>
        <p className="mt-0.5 text-xs text-muted/80">
          {[album.year ?? "Year unknown", album.reason]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <LogAlbumButton mbid={album.mbid} />

      <button
        type="button"
        onClick={hide}
        disabled={pending}
        aria-label={`Hide ${album.title} from suggestions`}
        title="Hide from suggestions"
        className="grid size-8 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-cream disabled:opacity-50"
      >
        <span aria-hidden>✕</span>
      </button>
    </li>
  );
}
