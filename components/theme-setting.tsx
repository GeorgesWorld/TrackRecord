"use client";

import { useSyncExternalStore } from "react";

import {
  defaultSetting,
  themeSettings,
  type ThemeSetting,
} from "@/lib/theme";
import {
  applySetting,
  getSettingSnapshot,
  subscribeToTheme,
} from "@/lib/theme-client";

const labels: Record<ThemeSetting, string> = {
  light: "Light",
  dark: "Dark",
  auto: "Auto",
};

export function ThemeSettingControl() {
  const setting = useSyncExternalStore(
    subscribeToTheme,
    getSettingSnapshot,
    () => defaultSetting,
  );

  return (
    <div>
      <div
        role="radiogroup"
        aria-label="Theme"
        className="inline-flex rounded-xl border border-line bg-surface/60 p-1"
      >
        {themeSettings.map((option) => {
          const active = setting === option;

          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => applySetting(option)}
              className={`rounded-lg px-3.5 py-1.5 text-sm transition-colors ${
                active
                  ? "bg-accent text-ink"
                  : "text-muted hover:text-cream"
              }`}
            >
              {labels[option]}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">
        Auto follows your operating system. This preference is stored in
        this browser.
      </p>
    </div>
  );
}
