"use client";

import { useState, useTransition } from "react";

import { autofillGenres, saveGenres } from "@/lib/actions/album";
import type { AlbumActionResult } from "@/lib/actions/album";

type GenreEditorProps = {
  albumId: string;
  initialGenres: string[];
  suggestions?: string[];
  allowAutofill?: boolean;
};

const MAX_GENRES = 8;

export function GenreEditor({
  albumId,
  initialGenres,
  suggestions = [],
  allowAutofill = true,
}: GenreEditorProps) {
  const [genres, setGenres] = useState(initialGenres);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<AlbumActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = new Set(genres.map((genre) => genre.toLowerCase()));
  const query = draft.trim().toLowerCase();
  const matches =
    query.length > 0
      ? suggestions
          .filter(
            (genre) =>
              !selected.has(genre.toLowerCase()) &&
              genre.toLowerCase().includes(query),
          )
          .slice(0, 6)
      : [];

  function persist(next: string[]) {
    setGenres(next);
    startTransition(async () => {
      const result = await saveGenres(albumId, next);
      setState(result);
      if (result.genres) setGenres(result.genres);
    });
  }

  function addGenres(raw: string) {
    if (pending || genres.length >= MAX_GENRES) return;

    const additions = raw
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    if (additions.length === 0) return;

    persist([...genres, ...additions]);
    setDraft("");
    setOpen(false);
  }

  function handleAdd() {
    addGenres(draft);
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
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium tracking-[0.16em] text-muted uppercase">
          Genres
        </span>
        {allowAutofill ? (
          <button
            type="button"
            onClick={handleAutofill}
            disabled={pending}
            className="rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
          >
            Auto-fill from MusicBrainz
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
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

      <div className="mt-3 flex flex-wrap gap-2">
        <div className="relative min-w-40 flex-1">
          <input
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleAdd();
              } else if (event.key === "Escape") {
                setOpen(false);
              }
            }}
            maxLength={120}
            placeholder="Add a genre…"
            aria-label="Add a genre"
            autoComplete="off"
            className="w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
          />
          {open && matches.length > 0 ? (
            <ul
              role="listbox"
              className="absolute top-full right-0 left-0 z-20 mt-1 max-h-56 overflow-auto rounded-lg border border-line bg-surface py-1 shadow-xl shadow-black/20"
            >
              {matches.map((genre) => (
                <li key={genre}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => addGenres(genre)}
                    className="block w-full px-3 py-1.5 text-left text-sm text-cream transition-colors hover:bg-surface-raised hover:text-accent"
                  >
                    {genre}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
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
    </div>
  );
}
