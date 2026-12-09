import {
  defaultSetting,
  isThemeSetting,
  modeStorageKey,
  resolveMode,
  themeColors,
  type ThemeMode,
  type ThemeSetting,
} from "./theme";

const changeEvent = "tr-theme-change";
const prefersDarkQuery = "(prefers-color-scheme: dark)";

let systemListenerAttached = false;

function prefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(prefersDarkQuery).matches
  );
}

function readSetting(): ThemeSetting {
  try {
    const stored = localStorage.getItem(modeStorageKey);
    if (isThemeSetting(stored)) return stored;
  } catch {
    // Storage can be unavailable, for example in private browsing.
  }
  return defaultSetting;
}

function paint(setting: ThemeSetting): void {
  const mode = resolveMode(setting, prefersDark());
  const root = document.documentElement;
  root.dataset.mode = mode;
  root.dataset.theme = setting;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", themeColors[mode]);
  }
}

function notify(): void {
  window.dispatchEvent(new Event(changeEvent));
}

/**
 * Keeps `auto` in sync when the operating system changes appearance. The
 * listener is attached once, after the first theme write in the browser.
 */
function attachSystemListener(): void {
  if (systemListenerAttached || typeof window === "undefined") return;
  systemListenerAttached = true;

  window.matchMedia(prefersDarkQuery).addEventListener("change", () => {
    if (readSetting() !== "auto") return;
    paint("auto");
    notify();
  });
}

export function getModeSnapshot(): ThemeMode {
  const value = document.documentElement.dataset.mode;
  return value === "light" || value === "dark"
    ? value
    : resolveMode(defaultSetting, false);
}

export function getSettingSnapshot(): ThemeSetting {
  return readSetting();
}

export function subscribeToTheme(listener: () => void): () => void {
  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", listener);

  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

/** Kept as an alias for callers that only care about the resolved mode. */
export const subscribeToMode = subscribeToTheme;

export function applySetting(setting: ThemeSetting): void {
  try {
    localStorage.setItem(modeStorageKey, setting);
  } catch {
    // Storage can be unavailable, for example in private browsing.
  }

  attachSystemListener();
  paint(setting);
  notify();
}

/** Applies an explicit Light/Dark choice; `auto` is chosen in Settings. */
export function applyMode(mode: ThemeMode): void {
  applySetting(mode);
}
