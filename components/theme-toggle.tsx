"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { defaultMode, type ThemeMode } from "@/lib/theme";
import {
  applyMode,
  getModeSnapshot,
  subscribeToMode,
} from "@/lib/theme-client";

const options: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden
      className="size-3.5"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="size-3.5"
    >
      <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8Z" />
    </svg>
  );
}

const icons = {
  light: <SunIcon />,
  dark: <MoonIcon />,
} satisfies Record<ThemeMode, ReactNode>;

export function ThemeToggle() {
  const mode = useSyncExternalStore(
    subscribeToMode,
    getModeSnapshot,
    () => defaultMode,
  );

  return (
    <div
      role="group"
      aria-label="Colour theme"
      className="flex items-center gap-0.5 rounded-full border border-line bg-surface/60 p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => applyMode(option.value)}
          aria-pressed={mode === option.value}
          aria-label={`${option.label} theme`}
          title={`${option.label} theme`}
          data-theme-option={option.value}
          className="theme-option flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-medium text-muted hover:text-cream"
        >
          {icons[option.value]}
          <span className="hidden sm:inline">{option.label}</span>
        </button>
      ))}
    </div>
  );
}
