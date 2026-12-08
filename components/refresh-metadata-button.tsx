"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { refreshAlbumMetadata } from "@/lib/actions/album";
import type { AlbumActionResult } from "@/lib/actions/album";

export function RefreshMetadataButton({ albumId }: { albumId: string }) {
  const router = useRouter();
  const [state, setState] = useState<AlbumActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function handleClick() {
    const confirmed = window.confirm(
      "Refresh title, artist, year, type and cover from MusicBrainz? Your genres and tracklist are kept.",
    );
    if (!confirmed) return;

    startTransition(async () => {
      const result = await refreshAlbumMetadata(albumId);
      setState(result);
      if (result.status === "saved") router.refresh();
    });
  }

  return (
    <div className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="text-left text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline disabled:opacity-60"
      >
        {pending ? "Refreshing…" : "Refresh metadata"}
      </button>
      {state ? (
        <span
          className={`text-[11px] ${
            state.status === "saved" ? "text-emerald-300" : "text-red-300"
          }`}
        >
          {state.message}
        </span>
      ) : null}
    </div>
  );
}
