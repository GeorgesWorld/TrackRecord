"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";

import {
  applyAlternativeCover,
  findAlternativeCovers,
  restoreMusicBrainzCover,
  uploadAlbumArt,
} from "@/lib/actions/album-art";
import type {
  AlbumArtActionState,
  AlternativeCover,
} from "@/lib/actions/types";

const initialState: AlbumArtActionState = { status: "idle" };

function StatusMessage({ state }: { state: AlbumArtActionState | null }) {
  if (!state || state.status === "idle" || !state.message) return null;
  return (
    <p
      role="status"
      className={`text-[11px] leading-relaxed ${
        state.status === "saved" ? "text-success" : "text-danger"
      }`}
    >
      {state.message}
    </p>
  );
}

export function AlbumArtControls({
  albumId,
  hasMbid,
}: {
  albumId: string;
  hasMbid: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [uploadState, uploadAction, uploadPending] = useActionState(
    uploadAlbumArt,
    initialState,
  );
  const [pending, startTransition] = useTransition();
  const [alternatives, setAlternatives] = useState<AlternativeCover[]>([]);
  const [actionState, setActionState] =
    useState<AlbumArtActionState | null>(null);

  useEffect(() => {
    if (uploadState.status === "saved") router.refresh();
  }, [uploadState, router]);

  function handleFindAlternatives() {
    setActionState(null);
    startTransition(async () => {
      const result = await findAlternativeCovers(albumId);
      if (result.status === "ready") {
        setAlternatives(result.covers);
      } else {
        setAlternatives([]);
        setActionState({ status: "error", message: result.message });
      }
    });
  }

  function handleApply(url: string) {
    setActionState(null);
    startTransition(async () => {
      const result = await applyAlternativeCover(albumId, url);
      setActionState(result);
      if (result.status === "saved") {
        setAlternatives([]);
        router.refresh();
      }
    });
  }

  function handleRestore() {
    setActionState(null);
    startTransition(async () => {
      const result = await restoreMusicBrainzCover(albumId);
      setActionState(result);
      if (result.status === "saved") router.refresh();
    });
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent"
      >
        {open ? "Close art options" : "Change art"}
      </button>

      {open ? (
        <div className="mt-2 space-y-3 rounded-xl border border-line bg-surface/60 p-3">
          <form action={uploadAction} className="space-y-2">
            <input type="hidden" name="albumId" value={albumId} />
            <label
              htmlFor="album-art-upload"
              className="block text-[10px] font-medium tracking-[0.14em] text-muted uppercase"
            >
              Upload image
            </label>
            <input
              id="album-art-upload"
              name="artwork"
              type="file"
              required
              accept="image/png,image/jpeg,image/webp"
              className="block w-full text-[11px] text-muted file:mr-2 file:rounded-md file:border file:border-line file:bg-ink/60 file:px-2 file:py-1 file:text-[11px] file:text-cream"
            />
            <button
              type="submit"
              disabled={uploadPending || pending}
              className="w-full rounded-md border border-line px-2.5 py-1.5 text-xs text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
            >
              {uploadPending ? "Uploading…" : "Upload art"}
            </button>
            <StatusMessage state={uploadState} />
          </form>

          {hasMbid ? (
            <div className="space-y-2 border-t border-line/70 pt-3">
              <button
                type="button"
                onClick={handleFindAlternatives}
                disabled={pending || uploadPending}
                className="w-full rounded-md border border-line px-2.5 py-1.5 text-xs text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
              >
                {pending ? "Working…" : "Find alternative art"}
              </button>
              <button
                type="button"
                onClick={handleRestore}
                disabled={pending || uploadPending}
                className="w-full text-[11px] text-muted underline-offset-4 transition-colors hover:text-cream hover:underline disabled:opacity-50"
              >
                Use MusicBrainz cover
              </button>
              <StatusMessage state={actionState} />
              {alternatives.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {alternatives.map((cover) => (
                    <button
                      key={cover.full}
                      type="button"
                      onClick={() => handleApply(cover.full)}
                      disabled={pending}
                      className="overflow-hidden rounded-md border border-line transition-colors hover:border-accent disabled:opacity-50"
                      title="Use this cover"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cover.thumb}
                        alt="Alternative cover"
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
