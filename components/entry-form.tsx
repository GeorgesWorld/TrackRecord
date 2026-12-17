"use client";

import { useRouter } from "next/navigation";
import {
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";

import { fetchTracklist } from "@/lib/actions/album";
import type { AlbumActionResult } from "@/lib/actions/album";
import { deleteEntry, saveEntry } from "@/lib/actions/entries";
import type { EntryActionState } from "@/lib/actions/types";
import { collectionStatusLabels } from "@/lib/collection";
import { DatePicker } from "./date-picker";
import { StarRating } from "./star-rating";
import { TrackPicker } from "./track-picker";

type EntryData = {
  id: string;
  status: string;
  rating: string | null;
  review: string | null;
  ratedOn: string | null;
  favouriteTracks: { title: string; position: number | null }[];
  tags: string[];
};

type EntryFormProps = {
  albumId: string;
  entry: EntryData | null;
  collectionStatus: "owned" | "wanted" | null;
  desertIslandCount: number;
  trackSuggestions?: string[];
  allowTracklistFetch?: boolean;
  genreEditor?: ReactNode;
  children?: ReactNode;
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

function todayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function EntryForm({
  albumId,
  entry,
  collectionStatus,
  desertIslandCount,
  trackSuggestions = [],
  allowTracklistFetch = true,
  genreEditor,
  children,
}: EntryFormProps) {
  const [rating, setRating] = useState(entry?.rating ?? "");
  const [status, setStatus] = useState(
    entry?.rating ? "listened" : (entry?.status ?? "want"),
  );
  const [collection, setCollection] = useState<"none" | "owned" | "wanted">(
    collectionStatus ?? "none",
  );
  const [ratedOn, setRatedOn] = useState(entry?.ratedOn ?? "");
  const [state, setState] = useState<EntryActionState>(initialState);
  const [pending, startTransition] = useTransition();
  const [tracklistState, setTracklistState] =
    useState<AlbumActionResult | null>(null);
  const [tracklistPending, startTracklistTransition] = useTransition();
  const router = useRouter();

  const islandDisabled =
    desertIslandCount >= 5 && rating !== "7" && rating !== "7.0";
  const listenLater = status === "want";

  function handleRating(value: string) {
    setRating(value);
    if (value) {
      setStatus("listened");
      // Default the first rating to today; re-rating keeps the earlier date.
      setRatedOn((current) => current || todayIso());
    }
  }

  function handleListenLater() {
    setRating("");
    setStatus("want");
    setRatedOn("");
  }

  function handleFetchTracklist() {
    startTracklistTransition(async () => {
      const result = await fetchTracklist(albumId);
      setTracklistState(result);
      if (result.status === "saved") router.refresh();
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    // The controlled selections are the source of truth; the native inputs can
    // be reset by the browser between renders.
    formData.set("collection", collection);
    formData.set("rating", rating);
    formData.set("ratedOn", listenLater ? "" : ratedOn);

    if (!listenLater && !ratedOn) {
      setState({
        status: "error",
        message: "Choose the date you rated this album.",
      });
      return;
    }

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
      setRatedOn("");
      setState({ status: "saved", message: "Entry removed." });
    });
  }

  return (
    <form key={entry?.id ?? "new"} onSubmit={handleSubmit} className="space-y-5">
      <section className="rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
            New Entry
          </h2>
          <span className="text-xs text-muted">
            {desertIslandCount}/5 Desert Island Disks used
          </span>
        </div>

        <div className="mt-6 space-y-6">
          <input type="hidden" name="rating" value={rating} />

          <div>
            <span className={labelClasses}>Rating</span>
            <StarRating
              value={rating}
              onChange={handleRating}
              islandDisabled={islandDisabled}
              actions={
                <button
                  type="button"
                  onClick={handleListenLater}
                  disabled={Boolean(rating)}
                  aria-pressed={status === "want"}
                  title={
                    rating
                      ? "Remove the rating to mark this album as Listen Later"
                      : "Listen Later"
                  }
                  className={`min-w-44 flex-1 rounded-lg border px-4 py-2.5 text-sm transition-colors ${
                    rating
                      ? "cursor-not-allowed border-line/60 text-muted/40"
                      : status === "want"
                        ? "border-accent/50 bg-accent/10 text-cream"
                        : "border-line text-muted hover:text-cream"
                  }`}
                >
                  Listen Later
                </button>
              }
            />
            {listenLater ? (
              <p className="mt-2 text-xs text-muted">
                Rate the album to add a review, rated date, tags or favourite
                tracks.
              </p>
            ) : null}
          </div>

          <div
            inert={listenLater}
            aria-disabled={listenLater}
            className={listenLater ? "space-y-6 opacity-50" : "space-y-6"}
          >
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium tracking-[0.16em] text-muted uppercase">
                  Favourite tracks
                </span>
                {allowTracklistFetch ? (
                  <button
                    type="button"
                    onClick={handleFetchTracklist}
                    disabled={tracklistPending || pending || listenLater}
                    className="rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
                  >
                    {tracklistPending
                      ? "Fetching…"
                      : trackSuggestions.length > 0
                        ? "Refresh tracklist"
                        : "Fetch tracklist"}
                  </button>
                ) : null}
              </div>
              <p className="mb-2 text-[11px] text-muted/80">
                {!allowTracklistFetch
                  ? "Up to three. Enter manually."
                  : trackSuggestions.length > 0
                    ? "Up to three. Pick from the tracklist or type your own."
                    : "Up to three. Fetch tracklist first, or enter manually."}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {[0, 1, 2].map((index) => (
                  <TrackPicker
                    key={index}
                    name={`favouriteTrack${index + 1}`}
                    defaultValue={entry?.favouriteTracks[index]?.title ?? ""}
                    suggestions={trackSuggestions}
                    placeholder={`Track ${index + 1}`}
                  />
                ))}
              </div>
              {tracklistState ? (
                <p
                  className={`mt-2 text-[11px] ${
                    tracklistState.status === "saved"
                      ? "text-success"
                      : "text-danger"
                  }`}
                >
                  {tracklistState.message}
                </p>
              ) : null}
            </div>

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
                <label htmlFor="ratedOn" className={labelClasses}>
                  Date rated
                </label>
                <DatePicker
                  id="ratedOn"
                  name="ratedOn"
                  value={ratedOn}
                  onChange={setRatedOn}
                  dialogLabel="Choose date rated"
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
          </div>

          {genreEditor ? <div>{genreEditor}</div> : null}

          <fieldset>
            <legend className={labelClasses}>Vinyl Collection</legend>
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
        </div>
      </section>

      {children}

      <section className="rounded-2xl border border-line bg-surface/50 px-5 py-4 sm:px-6">
        {state.status === "saved" ? (
          <p className="mb-3 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
            {state.message}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p className="mb-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
            {state.message}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:opacity-60"
          >
            {pending ? "Saving…" : entry ? "Save changes" : "Track record"}
          </button>

          {entry ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={pending}
              className="text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline disabled:opacity-60"
            >
              Remove entry
            </button>
          ) : null}
        </div>
      </section>
    </form>
  );
}
