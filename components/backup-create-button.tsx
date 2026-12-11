"use client";

import { useActionState } from "react";

import { createBackupNow } from "@/lib/actions/backups";
import type { BackupActionState } from "@/lib/actions/types";

const initialState: BackupActionState = { status: "idle" };

export function BackupCreateButton() {
  const [state, formAction, pending] = useActionState(
    createBackupNow,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
      >
        {pending ? "Creating backup…" : "Create backup now"}
      </button>
      {state.status === "saved" ? (
        <p className="text-xs text-success">{state.message}</p>
      ) : null}
      {state.status === "error" ? (
        <p className="text-xs text-danger">{state.message}</p>
      ) : null}
    </form>
  );
}
