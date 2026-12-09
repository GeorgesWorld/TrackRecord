"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import {
  applyAlbumMetadata,
  previewAlbumMetadata,
  type AlbumMetadataApplyResult,
  type AlbumMetadataField,
  type AlbumMetadataPreviewResult,
} from "@/lib/actions/album";

function displayValue(field: AlbumMetadataField, value: string | null) {
  if (field === "coverUrl") return value ? "Cover art available" : "No cover art";
  return value ?? "Not set";
}

export function RefreshMetadataButton({ albumId }: { albumId: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<AlbumMetadataPreviewResult | null>(
    null,
  );
  const [selected, setSelected] = useState<Set<AlbumMetadataField>>(new Set());
  const [result, setResult] = useState<AlbumMetadataApplyResult | null>(null);
  const [pending, startTransition] = useTransition();

  const changes = preview?.status === "ready" ? preview.changes : [];

  useEffect(() => {
    if (!changes.length) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPreview(null);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [changes.length]);

  function handlePreview() {
    setResult(null);

    startTransition(async () => {
      const next = await previewAlbumMetadata(albumId);
      setPreview(next);

      if (next.status === "ready") {
        setSelected(new Set(next.changes.map((change) => change.field)));
      }
    });
  }

  function toggleField(field: AlbumMetadataField) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });
  }

  function handleApply() {
    if (selected.size === 0) return;

    startTransition(async () => {
      const next = await applyAlbumMetadata(albumId, [...selected]);
      setResult(next);

      if (next.status === "saved") {
        setPreview(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={handlePreview}
        disabled={pending}
        className="text-left text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline disabled:opacity-60"
      >
        {pending && !changes.length ? "Checking MusicBrainz…" : "Refresh metadata"}
      </button>

      {preview?.status === "unchanged" ? (
        <span className="text-[11px] text-muted">{preview.message}</span>
      ) : null}
      {preview?.status === "error" ? (
        <span className="text-[11px] text-danger">{preview.message}</span>
      ) : null}
      {result ? (
        <span
          className={`text-[11px] ${
            result.status === "saved" ? "text-success" : "text-danger"
          }`}
        >
          {result.message}
        </span>
      ) : null}

      {changes.length > 0 ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="metadata-preview-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setPreview(null);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-5 shadow-2xl shadow-black/40 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="metadata-preview-heading"
                  className="text-sm font-semibold tracking-[0.22em] uppercase"
                >
                  Review metadata changes
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  MusicBrainz differs from the stored album. Choose what to
                  replace; unticked fields keep their current values.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close"
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-cream"
              >
                ✕
              </button>
            </div>

            <ul className="mt-5 divide-y divide-line rounded-xl border border-line">
              {changes.map((change) => {
                const checked = selected.has(change.field);

                return (
                  <li key={change.field}>
                    <label className="flex cursor-pointer items-start gap-3 p-3 transition-colors hover:bg-surface-raised/50">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleField(change.field)}
                        className="mt-0.5 size-4 accent-[var(--accent)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-medium tracking-[0.12em] text-muted uppercase">
                          {change.label}
                        </span>
                        <span className="mt-1 grid gap-1 text-sm sm:grid-cols-2 sm:gap-3">
                          <span className="truncate text-muted line-through decoration-danger/50">
                            {displayValue(change.field, change.before)}
                          </span>
                          <span className="truncate text-cream">
                            {displayValue(change.field, change.after)}
                          </span>
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPreview(null)}
                disabled={pending}
                className="rounded-md border border-line px-3 py-2 text-sm text-muted transition-colors hover:text-cream disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={pending || selected.size === 0}
                className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:opacity-60"
              >
                {pending
                  ? "Applying…"
                  : `Apply ${selected.size} change${selected.size === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
