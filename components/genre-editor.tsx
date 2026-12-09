"use client";

import { useState, useTransition } from "react";

import { autofillGenres, saveGenres } from "@/lib/actions/album";
import type { AlbumActionResult } from "@/lib/actions/album";

type GenreEditorProps = {
  albumId: string;
  initialGenres: string[];
};

const MAX_GENRES = 8;

export function GenreEditor({ albumId, initialGenres }: GenreEditorProps) {
  const [genres, setGenres] = useState(initialGenres);
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<AlbumActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function persist(next: string[]) {
    setGenres(next);
    startTransition(async () => {
      const result = await saveGenres(albumId, next);
      setState(result);
      if (result.genres) setGenres(result.genres);
    });
  }

  function handleAdd() {
    if (pending || genres.length >= MAX_GENRES) return;

    const additions = draft
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    if (additions.length === 0) return;

    persist([...genres, ...additions]);
    setDraft("");
  }

  function handleRemove(genre: string) {
    persist(genres.filter((item) => item !== genre));
  }

  function handleAutofill() {
    startTransition(async () => {
      const result = await autofillGenres(albumId);
      setState(result);
      if (result.genres) setGenres(result.genres);
    });
  }

  return (
    <section className="rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
          Genres
        </h2>
        <button
          type="button"
          onClick={handleAutofill}
          disabled={pending}
          className="rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
        >
          Auto-fill from MusicBrainz
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {genres.length === 0 ? (
          <p className="text-xs text-muted">
            No genres yet — add your own below.
          </p>
        ) : (
          genres.map((genre) => (
            <span
              key={genre}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-ink/50 py-1 pr-1 pl-2.5 text-[11px] text-cream"
            >
              {genre}
              <button
                type="button"
                onClick={() => handleRemove(genre)}
                disabled={pending}
                aria-label={`Remove ${genre}`}
                className="grid size-4 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-danger disabled:opacity-60"
              >
                ✕
              </button>
            </span>
          ))
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              handleAdd();
            }
          }}
          maxLength={120}
          placeholder="Add a genre…"
          aria-label="Add a genre"
          className="min-w-40 flex-1 rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={pending || !draft.trim() || genres.length >= MAX_GENRES}
          className="rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
        >
          Add
        </button>
        <span className="self-center text-[11px] text-muted/70">
          {genres.length}/{MAX_GENRES}
        </span>
      </div>

      {state ? (
        <p
          className={`mt-3 text-xs ${
            state.status === "saved" ? "text-success" : "text-danger"
          }`}
        >
          {state.message}
        </p>
      ) : null}
    </section>
  );
}
