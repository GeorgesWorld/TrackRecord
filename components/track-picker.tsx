"use client";

import { useEffect, useRef, useState } from "react";

type TrackPickerProps = {
  name: string;
  defaultValue?: string;
  suggestions: string[];
  placeholder?: string;
};

const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 py-2.5 pr-9 pl-3 text-sm text-cream placeholder:text-muted/60 transition-colors hover:border-line/80 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";

export function TrackPicker({
  name,
  defaultValue = "",
  suggestions,
  placeholder,
}: TrackPickerProps) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const uniqueSuggestions = Array.from(new Set(suggestions));
  const query = value.trim().toLowerCase();
  const matches = query
    ? uniqueSuggestions.filter((title) =>
        title.toLowerCase().includes(query),
      )
    : uniqueSuggestions;

  function choose(title: string) {
    setValue(title);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        name={name}
        value={value}
        maxLength={200}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            return;
          }
          if (event.key === "Enter" && open) {
            event.preventDefault();
            setOpen(false);
          }
        }}
        className={inputClasses}
      />
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Show track suggestions"
        aria-expanded={open}
        className="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted transition-colors hover:text-cream"
      >
        <span aria-hidden>▾</span>
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Track suggestions"
          className="absolute top-full left-0 z-40 mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-2xl shadow-black/30"
        >
          {matches.length > 0 ? (
            matches.map((title) => (
              <button
                key={title}
                type="button"
                role="option"
                aria-selected={title === value}
                onClick={() => choose(title)}
                className={`block w-full truncate rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                  title === value
                    ? "bg-accent/15 text-cream"
                    : "text-muted hover:bg-surface-raised hover:text-cream"
                }`}
              >
                {title}
              </button>
            ))
          ) : (
            <p className="px-2.5 py-2 text-xs text-muted">
              No matching tracks — your own title will be saved.
            </p>
          )}

          {value ? (
            <button
              type="button"
              onClick={() => setValue("")}
              className="mt-1 block w-full rounded-md border-t border-line/70 px-2.5 py-2 text-left text-xs text-muted transition-colors hover:text-cream"
            >
              Clear
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
