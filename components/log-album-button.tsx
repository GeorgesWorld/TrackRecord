"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogAlbumButton({ mbid }: { mbid: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
