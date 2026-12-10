"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { AlbumCover } from "@/components/album-cover";
import { LogAlbumButton } from "@/components/log-album-button";
import {
  dismissSuggestion,
  type SuggestionHideMode,
} from "@/lib/actions/discovery";
import type { DiscoveryAlbum } from "@/lib/discovery";

export function SuggestionRow({ album }: { album: DiscoveryAlbum }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const containerRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [menuOpen]);

  function hide(hideFor: SuggestionHideMode) {
    setMenuOpen(false);
    startTransition(async () => {
      await dismissSuggestion(album.mbid, hideFor);
      setHidden(true);
      router.refresh();
    });
  }

  if (hidden) return null;

  return (
    <li
      ref={containerRef}
      className={`relative flex items-center gap-4 rounded-xl border border-line bg-surface/60 p-3 transition-colors hover:border-line/80 hover:bg-surface-raised/60 ${
        pending ? "opacity-50" : ""
      }`}
    >
      <AlbumCover
        src={album.coverUrl}
        alt={`${album.title} cover`}
        title={album.title}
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
        onClick={() => setMenuOpen((value) => !value)}
        disabled={pending}
        aria-expanded={menuOpen}
        aria-label={`Hide ${album.title} from suggestions`}
        title="Hide from suggestions"
        className="grid size-8 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-cream disabled:opacity-50"
      >
        <span aria-hidden>✕</span>
      </button>

      {menuOpen ? (
        <div
          role="menu"
          aria-label={`Hide ${album.title}`}
          className="absolute top-full right-0 z-30 mt-1 w-48 rounded-xl border border-line bg-surface p-1.5 text-left shadow-2xl shadow-black/30"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => hide("month")}
            className="block w-full rounded-md px-2.5 py-2 text-xs text-muted transition-colors hover:bg-surface-raised hover:text-cream"
          >
            Hide for 30 days
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => hide("forever")}
            className="block w-full rounded-md px-2.5 py-2 text-xs text-muted transition-colors hover:bg-surface-raised hover:text-cream"
          >
            Never show again
          </button>
        </div>
      ) : null}
    </li>
  );
}
