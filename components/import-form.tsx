"use client";

import Link from "next/link";
import { useActionState } from "react";

import { importAlbums } from "@/lib/actions/settings";
import type { SettingsActionState } from "@/lib/actions/types";

const initialState: SettingsActionState = { status: "idle" };

export function ImportForm() {
  const [state, formAction, pending] = useActionState(
    importAlbums,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label
          htmlFor="csv-file"
          className="mb-1.5 block text-xs font-medium tracking-[0.16em] text-muted uppercase"
        >
          CSV file
        </label>
        <input
          id="csv-file"
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
          className="block w-full cursor-pointer rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-accent/15 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-accent hover:file:bg-accent/25"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:opacity-60"
        >
          {pending ? "Importing…" : "Import CSV"}
        </button>
        <Link
          href="/templates/trackrecord-import.csv"
          download
          className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          Download template
        </Link>
        <span className="text-[11px] text-muted/80">
          UTF-8, up to 500 rows and 512 KB.
        </span>
      </div>

      {pending ? (
        <p className="text-xs text-muted">
          New albums are looked up on MusicBrainz at one request per second, so
          a large import can take a few minutes. Keep this tab open.
        </p>
      ) : null}

      {!pending && state.status === "saved" ? (
        <p className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs leading-relaxed text-success">
          {state.message}
        </p>
      ) : null}
      {!pending && state.status === "error" ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs leading-relaxed text-danger">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
