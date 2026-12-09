"use client";

import { useEffect, useRef, useState } from "react";

type DatePickerProps = {
  name: string;
  defaultValue?: string | null;
  id?: string;
};

const displayFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const monthFormatter = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});

const dayLabelFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const weekdayLabels = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function toIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function shiftMonth(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
}

function buildMonthCells(month: Date): (number | null)[] {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells: (number | null)[] = Array.from(
    { length: firstWeekday },
    () => null,
  );

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(day);
  }

  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function DatePicker({
  name,
  defaultValue = "",
  id,
}: DatePickerProps) {
  const initial = parseIso(defaultValue ?? "");
  const [value, setValue] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() =>
    startOfMonth(initial ?? new Date()),
  );
  const [focusedDay, setFocusedDay] = useState(() =>
    toIso(initial ?? new Date()),
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());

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

  useEffect(() => {
    if (!open) return;
    dayRefs.current.get(focusedDay)?.focus();
  }, [open, focusedDay, viewMonth]);

  function openPicker() {
    const date = parseIso(value) ?? new Date();
    setViewMonth(startOfMonth(date));
    setFocusedDay(toIso(date));
    setOpen(true);
  }

  function closePicker() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function select(iso: string) {
    setValue(iso);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function moveFocus(days: number) {
    const current = parseIso(focusedDay) ?? new Date();
    const target = new Date(current);
    target.setDate(target.getDate() + days);
    setFocusedDay(toIso(target));
    setViewMonth(startOfMonth(target));
  }

  function handleGridKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        moveFocus(-1);
        break;
      case "ArrowRight":
        event.preventDefault();
        moveFocus(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveFocus(-7);
        break;
      case "ArrowDown":
        event.preventDefault();
        moveFocus(7);
        break;
      case "PageUp":
        event.preventDefault();
        moveFocus(-30);
        break;
      case "PageDown":
        event.preventDefault();
        moveFocus(30);
        break;
      case "Escape":
        event.preventDefault();
        closePicker();
        break;
    }
  }

  const today = toIso(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = toIso(yesterdayDate);

  return (
    <div ref={containerRef} className="relative">
      <input type="hidden" name={name} value={value} />

      <button
        ref={triggerRef}
        type="button"
        id={id}
        onClick={() => (open ? closePicker() : openPicker())}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-ink/60 px-3 py-2.5 text-left text-sm text-cream transition-colors hover:border-line/80 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
      >
        <span className={value ? "text-cream" : "text-muted/60"}>
          {value
            ? (displayFormatter.format(parseIso(value) ?? new Date()))
            : "Select a date"}
        </span>
        <span aria-hidden className="text-muted">
          ▾
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Choose date listened"
          className="absolute top-full left-0 z-40 mt-2 w-72 rounded-xl border border-line bg-surface p-3 shadow-2xl shadow-black/30"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMonth((month) => shiftMonth(month, -1))}
              aria-label="Previous month"
              className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-surface-raised hover:text-cream"
            >
              ‹
            </button>
            <p className="text-sm font-medium text-cream">
              {monthFormatter.format(viewMonth)}
            </p>
            <button
              type="button"
              onClick={() => setViewMonth((month) => shiftMonth(month, 1))}
              aria-label="Next month"
              className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-surface-raised hover:text-cream"
            >
              ›
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 text-center text-[10px] tracking-[0.1em] text-muted/70 uppercase">
            {weekdayLabels.map((label) => (
              <span key={label} className="py-1">
                {label}
              </span>
            ))}
          </div>

          <div
            onKeyDown={handleGridKeyDown}
            className="grid grid-cols-7 gap-0.5"
          >
            {buildMonthCells(viewMonth).map((day, index) => {
              if (day === null) {
                return <span key={`empty-${index}`} />;
              }

              const date = new Date(
                viewMonth.getFullYear(),
                viewMonth.getMonth(),
                day,
              );
              const iso = toIso(date);
              const selected = iso === value;
              const isToday = iso === today;

              return (
                <button
                  key={iso}
                  ref={(element) => {
                    if (element) dayRefs.current.set(iso, element);
                    else dayRefs.current.delete(iso);
                  }}
                  type="button"
                  tabIndex={iso === focusedDay ? 0 : -1}
                  onClick={() => select(iso)}
                  aria-label={dayLabelFormatter.format(date)}
                  aria-pressed={selected}
                  className={`grid size-8 place-items-center rounded-md text-xs transition-colors ${
                    selected
                      ? "bg-accent font-semibold text-ink"
                      : isToday
                        ? "border border-accent/50 text-accent hover:bg-accent/10"
                        : "text-cream hover:bg-surface-raised"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-3">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => select(today)}
                className="rounded-md border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-cream"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => select(yesterday)}
                className="rounded-md border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-cream"
              >
                Yesterday
              </button>
            </div>
            {value ? (
              <button
                type="button"
                onClick={() => select("")}
                className="text-xs text-muted underline-offset-4 hover:text-cream hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
