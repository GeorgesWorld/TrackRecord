"use client";

import { useActionState } from "react";

import { createCustomAlbum } from "@/lib/actions/custom-album";
import type { CustomAlbumActionState } from "@/lib/actions/types";

const initialState: CustomAlbumActionState = { status: "idle" };

const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";
const labelClasses =
  "mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase";

export function CustomAlbumForm() {
  const [state, formAction, pending] = useActionState(
    createCustomAlbum,
    initialState,
  );

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="custom-title" className={labelClasses}>
            Album title
          </label>
          <input
            id="custom-title"
            name="title"
            required
            autoFocus
            maxLength={300}
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="custom-artist" className={labelClasses}>
            Artist
          </label>
          <input
            id="custom-artist"
            name="artist"
            required
            maxLength={300}
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="custom-year" className={labelClasses}>
            Year (optional)
          </label>
          <input
            id="custom-year"
            name="year"
            type="number"
            min={1000}
            max={2100}
            placeholder="2026"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="custom-type" className={labelClasses}>
            Type
          </label>
          <select
            id="custom-type"
            name="primaryType"
            defaultValue="Album"
            className={inputClasses}
          >
            <option value="Album">Album</option>
            <option value="EP">EP</option>
            <option value="Single">Single</option>
            <option value="Compilation">Compilation</option>
            <option value="Live">Live</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="custom-artwork" className={labelClasses}>
          Album art (optional)
        </label>
        <input
          id="custom-artwork"
          name="artwork"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="block w-full text-xs text-muted file:mr-3 file:rounded-md file:border file:border-line file:bg-ink/60 file:px-3 file:py-2 file:text-xs file:text-cream"
        />
        <p className="mt-1.5 text-[11px] text-muted/80">
          PNG, JPEG or WebP, up to 5 MB. You can upload or replace art later.
        </p>
      </div>

      {state.status === "error" && state.message ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {state.message}
        </p>
      ) : null}

      <p className="text-[11px] leading-relaxed text-muted/80">
        This creates the album without MusicBrainz metadata and adds it to
        Listen Later. After creating it you can add genres, upload different
        art, or rate it on the album page.
      </p>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create custom entry"}
      </button>
    </form>
  );
}
