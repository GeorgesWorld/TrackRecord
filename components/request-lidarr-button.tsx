"use client";

import { useState, useTransition } from "react";

import {
  requestLidarrAlbum,
  type LidarrActionState,
} from "@/lib/actions/integrations";

export function RequestInLidarrButton({ albumId }: { albumId: string }) {
  const [state, setState] = useState<LidarrActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      setState(await requestLidarrAlbum(albumId));
    });
  }

  const done =
    state.status === "requested" || state.status === "already-requested";

  return (
    <div className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending || done}
        className="text-left text-xs text-accent underline-offset-4 transition-colors hover:text-cream hover:underline disabled:opacity-70"
      >
        {pending
          ? "Requesting…"
          : done
            ? state.status === "already-requested"
              ? "Already in Lidarr"
              : "Requested in Lidarr"
            : "Request in Lidarr"}
      </button>
      {state.status === "error" && state.message ? (
        <span className="max-w-64 text-[11px] text-danger">
          {state.message}
        </span>
      ) : null}
      {done && state.message ? (
        <span className="max-w-64 text-[11px] text-success">
          {state.message}
        </span>
      ) : null}
    </div>
  );
}
