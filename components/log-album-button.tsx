"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogAlbumButton({
  mbid,
  trackedAlbumId,
}: {
  mbid: string;
  trackedAlbumId?: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (trackedAlbumId) {
    return (
      <Link
        href={`/album/${trackedAlbumId}`}
        className="rounded-md border border-line bg-surface/60 px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/40 hover:text-cream"
      >
        Already tracked
      </Link>
    );
  }

  async function handleClick() {
    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/albums", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mbid }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        album?: { id: string };
        error?: string;
      };

      if (!response.ok || !data.album) {
        throw new Error(data.error ?? "Could not track album");
      }

      router.push(`/album/${data.album.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not track album");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="rounded-md bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/25 disabled:opacity-60"
      >
        {busy ? "Tracking…" : "Track"}
      </button>
      {error ? (
        <span className="max-w-36 text-right text-[10px] text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}
