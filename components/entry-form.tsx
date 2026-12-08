"use client";

import { useState, useTransition, type FormEvent } from "react";

import { deleteEntry, saveEntry } from "@/lib/actions/entries";
import type { EntryActionState } from "@/lib/actions/types";
import { collectionStatusLabels } from "@/lib/collection";
import { StarRating } from "./star-rating";

type EntryData = {
  id: string;
  status: string;
  rating: string | null;
  review: string | null;
  listenedOn: string | null;
  favouriteTracks: { title: string; position: number | null }[];
  tags: string[];
};

type EntryFormProps = {
  albumId: string;
  entry: EntryData | null;
  collectionStatus: "owned" | "wanted" | null;
  desertIslandCount: number;
  trackSuggestions?: string[];
};

const initialState: EntryActionState = { status: "idle" };

const collectionOptions = [
  { value: "none", label: "Not in collection" },
  { value: "owned", label: collectionStatusLabels.owned },
  { value: "wanted", label: collectionStatusLabels.wanted },
] as const;

const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 px-3 py-2.5 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";

const labelClasses =
  "mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase";

export default function EntryForm({
  albumId,
  entry,
  collectionStatus,
  desertIslandCount,
  trackSuggestions = [],
}: EntryFormProps) {
  const [rating, setRating] = useState(entry?.rating ?? "");
  const [status, setStatus] = useState(entry?.status ?? "want");
  const [collection, setCollection] = useState<"none" | "owned" | "wanted">(
    collectionStatus ?? "none",
  );
  const [state, setState] = useState<EntryActionState>(initialState);
  const [pending, startTransition] = useTransition();

  const islandDisabled =
    desertIslandCount >= 5 && rating !== "7" && rating !== "7.0";

  function handleRating(value: string) {
    setRating(value);
    if (value) setStatus("listened");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    // The controlled selections are the source of truth; the native inputs can
    // be reset by the browser between renders.
    formData.set("status", status);
    formData.set("collection", collection);
    formData.set("rating", rating);

    startTransition(async () => {
      setState(await saveEntry(albumId, formData));
    });
  }

  function handleDelete() {
    if (!window.confirm("Remove this entry?")) return;

    startTransition(async () => {
      await deleteEntry(albumId);
      setRating("");
      setStatus("want");
      setState({ status: "saved", message: "Entry removed." });
    });
  }

  return (
    <section className="rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
          Your entry
        </h2>
        <span className="text-xs text-muted">
          {desertIslandCount}/5 desert island discs used
        </span>
      </div>

      <form
        key={entry?.id ?? "new"}
        onSubmit={handleSubmit}
        className="mt-6 space-y-6"
      >
        <input type="hidden" name="rating" value={rating} />

        <div>
          <span className={labelClasses}>Rating</span>
          <StarRating
            value={rating}
            onChange={handleRating}
            islandDisabled={islandDisabled}
          />
        </div>

        <fieldset>
          <legend className={labelClasses}>Status</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["want", "listened"] as const).map((option) => (
              <label
                key={option}
                className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-sm transition-colors ${
                  status === option
                    ? "border-accent/50 bg-accent/10 text-cream"
                    : "border-line text-muted hover:text-cream"
                }`}
              >
                <input
                  type="radio"
                  name="status"
                  value={option}
                  checked={status === option}
                  onChange={() => setStatus(option)}
                  className="sr-only"
                />
                {option === "want" ? "Want to listen" : "Listened"}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="review" className={labelClasses}>
            Review
          </label>
          <textarea
            id="review"
            name="review"
            rows={3}
            maxLength={4000}
            defaultValue={entry?.review ?? ""}
            placeholder="A few thoughts…"
            className={`${inputClasses} resize-y`}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="listenedOn" className={labelClasses}>
              Date listened
            </label>
            <input
              id="listenedOn"
              name="listenedOn"
              type="date"
              defaultValue={entry?.listenedOn ?? ""}
              className={inputClasses}
            />
          </div>
          <div>
            <label htmlFor="tags" className={labelClasses}>
              Tags
            </label>
            <input
              id="tags"
              name="tags"
              maxLength={500}
              defaultValue={entry?.tags.join(", ") ?? ""}
              placeholder="jazz, late night"
              className={inputClasses}
            />
            <p className="mt-1.5 text-[11px] text-muted/80">
              Comma separated, up to 10.
            </p>
          </div>
        </div>

        <fieldset>
          <legend className={labelClasses}>Collection</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {collectionOptions.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-sm transition-colors ${
                  collection === option.value
                    ? "border-accent/50 bg-accent/10 text-cream"
                    : "border-line text-muted hover:text-cream"
                }`}
              >
                <input
                  type="radio"
                  name="collection"
                  value={option.value}
                  checked={collection === option.value}
                  onChange={() => setCollection(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <span className={labelClasses}>Favourite tracks</span>
          <p className="mb-2 text-[11px] text-muted/80">
            {trackSuggestions.length > 0
              ? "Up to three. Pick from the tracklist or type your own."
              : "Up to three, typed manually."}
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <input
                key={index}
                name={`favouriteTrack${index + 1}`}
                maxLength={200}
                list={
                  trackSuggestions.length > 0
                    ? "tracklist-suggestions"
                    : undefined
                }
                defaultValue={entry?.favouriteTracks[index]?.title ?? ""}
                placeholder={`Track ${index + 1}`}
                className={inputClasses}
              />
            ))}
          </div>
          {trackSuggestions.length > 0 ? (
            <datalist id="tracklist-suggestions">
              {Array.from(new Set(trackSuggestions)).map((title) => (
                <option key={title} value={title} />
              ))}
            </datalist>
          ) : null}
        </div>

        {state.status === "saved" ? (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {state.message}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {state.message}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:opacity-60"
          >
            {pending ? "Saving…" : entry ? "Save changes" : "Log album"}
          </button>

          {entry ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={pending}
              className="text-xs text-muted underline-offset-4 transition-colors hover:text-red-300 hover:underline disabled:opacity-60"
            >
              Remove entry
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}
