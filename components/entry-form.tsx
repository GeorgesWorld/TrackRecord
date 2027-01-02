"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";

import { fetchTracklist } from "@/lib/actions/album";
import type { AlbumActionResult } from "@/lib/actions/album";
import { deleteEntry, discardEntry, saveEntry } from "@/lib/actions/entries";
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

type CollectionValue = "none" | "owned" | "wanted";
type EntryStatus = "want" | "listened";

type EntryFormValues = {
  rating: string;
  status: EntryStatus;
  collection: CollectionValue;
  ratedOn: string;
  review: string;
  tags: string;
  favouriteTracks: [string, string, string];
};

type AutoSaveState = {
  status: "idle" | "saving" | "saved" | "error";
  message?: string;
};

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

function initialValues(
  entry: EntryData | null,
  collectionStatus: "owned" | "wanted" | null,
): EntryFormValues {
  const status: EntryStatus = entry?.rating
    ? "listened"
    : entry?.status === "listened"
      ? "listened"
      : "want";

  return {
    rating: entry?.rating ?? "",
    status,
    collection: collectionStatus ?? "none",
    ratedOn: entry?.ratedOn ?? "",
    review: entry?.review ?? "",
    tags: entry?.tags.join(", ") ?? "",
    favouriteTracks: [
      entry?.favouriteTracks[0]?.title ?? "",
      entry?.favouriteTracks[1]?.title ?? "",
      entry?.favouriteTracks[2]?.title ?? "",
    ],
  };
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
  const router = useRouter();
  const [values, setValues] = useState<EntryFormValues>(() =>
    initialValues(entry, collectionStatus),
  );
  const valuesRef = useRef(values);
  const [newEntryMode, setNewEntryMode] = useState(!entry);
  const [hasEntry, setHasEntry] = useState(Boolean(entry));
  const hasEntryRef = useRef(Boolean(entry));
  const [autoSave, setAutoSave] = useState<AutoSaveState>({ status: "idle" });
  const [finishing, setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const saveTimerRef = useRef<number | null>(null);
  const pendingValuesRef = useRef<EntryFormValues | null>(null);
  const saveChainRef = useRef<Promise<EntryActionState>>(
    Promise.resolve({ status: "idle" }),
  );
  const [tracklistState, setTracklistState] =
    useState<AlbumActionResult | null>(null);
  const [tracklistPending, startTracklistTransition] = useTransition();

  useEffect(
    () => () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    },
    [],
  );

  const islandDisabled =
    desertIslandCount >= 5 &&
    values.rating !== "7" &&
    values.rating !== "7.0";
  const listenLater = values.status === "want";
  const busy =
    autoSave.status === "saving" || finishing || discarding || tracklistPending;

  function toFormData(snapshot: EntryFormValues): FormData {
    const formData = new FormData();
    formData.set("rating", snapshot.rating);
    formData.set("review", snapshot.review);
    formData.set("ratedOn", snapshot.status === "want" ? "" : snapshot.ratedOn);
    formData.set("favouriteTrack1", snapshot.favouriteTracks[0]);
    formData.set("favouriteTrack2", snapshot.favouriteTracks[1]);
    formData.set("favouriteTrack3", snapshot.favouriteTracks[2]);
    formData.set("tags", snapshot.tags);
    formData.set("collection", snapshot.collection);
    return formData;
  }

  function enqueueSave(snapshot: EntryFormValues): Promise<EntryActionState> {
    setAutoSave({ status: "saving" });
    const task = async (): Promise<EntryActionState> => {
      try {
        const result = await saveEntry(albumId, toFormData(snapshot));
        if (result.status === "error") {
          setAutoSave({
            status: "error",
            message: result.message ?? "Could not save your entry.",
          });
          return result;
        }
        if (!hasEntryRef.current) {
          hasEntryRef.current = true;
          setHasEntry(true);
        }
        setAutoSave({ status: "saved", message: "Saved." });
        return result;
      } catch {
        const result: EntryActionState = {
          status: "error",
          message: "Could not save your entry.",
        };
        setAutoSave({ status: "error", message: result.message });
        return result;
      }
    };

    const queued = saveChainRef.current.then(task, task);
    saveChainRef.current = queued.then(
      (result) => result,
      (): EntryActionState => ({
        status: "error",
        message: "Could not save your entry.",
      }),
    );
    return queued;
  }

  function flushSave(): Promise<EntryActionState> {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const snapshot = pendingValuesRef.current;
    pendingValuesRef.current = null;
    if (!snapshot) return saveChainRef.current;
    return enqueueSave(snapshot);
  }

  function scheduleSave(snapshot: EntryFormValues, immediate: boolean) {
    pendingValuesRef.current = snapshot;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (immediate) {
      void flushSave();
      return;
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushSave();
    }, 700);
  }

  function applyChange(
    patch: Partial<EntryFormValues>,
    immediate: boolean,
  ) {
    const next = { ...valuesRef.current, ...patch };
    valuesRef.current = next;
    setValues(next);
    scheduleSave(next, immediate);
  }

  function handleRating(value: string) {
    if (!value) {
      // Wait for a new rating or Listen Later before changing the saved state.
      const next = { ...valuesRef.current, rating: "" };
      valuesRef.current = next;
      setValues(next);
      return;
    }

    applyChange(
      {
        rating: value,
        status: "listened",
        ratedOn: valuesRef.current.ratedOn || todayIso(),
      },
      true,
    );
  }

  function handleListenLater() {
    applyChange({ rating: "", status: "want", ratedOn: "" }, true);
  }

  function handleFetchTracklist() {
    startTracklistTransition(async () => {
      const result = await fetchTracklist(albumId);
      setTracklistState(result);
      if (result.status === "saved") router.refresh();
    });
  }

  async function handleFinish() {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingValuesRef.current = null;
    setFinishing(true);
    const result = await enqueueSave(valuesRef.current);
    setFinishing(false);
    if (result.status === "saved") {
      setNewEntryMode(false);
      router.refresh();
    }
  }

  async function handleDiscard() {
    if (!window.confirm("Discard this entry?")) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingValuesRef.current = null;
    setDiscarding(true);
    await saveChainRef.current;
    const result = await discardEntry(albumId, collectionStatus);
    setDiscarding(false);
    if (result.status === "error") {
      setAutoSave({
        status: "error",
        message: result.message ?? "Could not discard the entry.",
      });
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function handleDelete() {
    if (!window.confirm("Remove this entry?")) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingValuesRef.current = null;
    setDiscarding(true);
    await saveChainRef.current;
    await deleteEntry(albumId);
    setDiscarding(false);
    router.push("/");
    router.refresh();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newEntryMode) void handleFinish();
  }

  return (
    <form
      key={entry?.id ?? "new"}
      onSubmit={handleSubmit}
      onBlurCapture={() => {
        if (pendingValuesRef.current) void flushSave();
      }}
      className="space-y-5"
    >
      {newEntryMode ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleFinish()}
            disabled={finishing || discarding}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:opacity-60"
          >
            {finishing ? "Saving…" : "Track record"}
          </button>
          <button
            type="button"
            onClick={() => void handleDiscard()}
            disabled={finishing || discarding}
            className="text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline disabled:opacity-60"
          >
            {discarding ? "Discarding…" : "Discard entry"}
          </button>
        </div>
      ) : null}

      <section className="rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
            {newEntryMode ? "New Entry" : "Entry"}
          </h2>
          <div className="flex items-center gap-3">
            {autoSave.status === "saving" ? (
              <span className="text-[11px] text-muted">Saving…</span>
            ) : null}
            {autoSave.status === "saved" && hasEntry ? (
              <span className="text-[11px] text-success">Saved</span>
            ) : null}
            <span className="text-xs text-muted">
              {desertIslandCount}/5 Desert Island Disks used
            </span>
          </div>
        </div>

        {autoSave.status === "error" ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {autoSave.message ?? "Could not save your entry."}
          </p>
        ) : null}

        <div className="mt-6 space-y-6">
          <input type="hidden" name="rating" value={values.rating} />

          <div>
            <span className={labelClasses}>Rating</span>
            <StarRating
              value={values.rating}
              onChange={handleRating}
              islandDisabled={islandDisabled}
              actions={
                <button
                  type="button"
                  onClick={handleListenLater}
                  disabled={Boolean(values.rating)}
                  aria-pressed={listenLater}
                  title={
                    values.rating
                      ? "Remove the rating to mark this album as Listen Later"
                      : "Listen Later"
                  }
                  className={`min-w-44 flex-1 rounded-lg border px-4 py-2.5 text-sm transition-colors ${
                    values.rating
                      ? "cursor-not-allowed border-line/60 text-muted/40"
                      : listenLater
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
                    disabled={tracklistPending || busy || listenLater}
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
                    : "Up to three. The tracklist may still be loading; fetch it now or enter manually."}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {[0, 1, 2].map((index) => (
                  <TrackPicker
                    key={index}
                    name={`favouriteTrack${index + 1}`}
                    value={values.favouriteTracks[index]}
                    onChange={(value) => {
                      const nextTracks = [...valuesRef.current.favouriteTracks] as [
                        string,
                        string,
                        string,
                      ];
                      nextTracks[index] = value;
                      applyChange({ favouriteTracks: nextTracks }, false);
                    }}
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
                value={values.review}
                onChange={(event) =>
                  applyChange({ review: event.target.value }, false)
                }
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
                  value={values.ratedOn}
                  onChange={(value) => applyChange({ ratedOn: value }, true)}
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
                  value={values.tags}
                  onChange={(event) =>
                    applyChange({ tags: event.target.value }, false)
                  }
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
                    values.collection === option.value
                      ? "border-accent/50 bg-accent/10 text-cream"
                      : "border-line text-muted hover:text-cream"
                  }`}
                >
                  <input
                    type="radio"
                    name="collection"
                    value={option.value}
                    checked={values.collection === option.value}
                    onChange={() =>
                      applyChange({ collection: option.value }, true)
                    }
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

      {!newEntryMode ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={discarding}
            className="text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline disabled:opacity-60"
          >
            Remove entry
          </button>
        </div>
      ) : null}
    </form>
  );
}
