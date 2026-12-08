import {
  defaultMode,
  isThemeMode,
  modeStorageKey,
  themeColors,
  type ThemeMode,
} from "./theme";

const changeEvent = "tr-theme-change";

export function getModeSnapshot(): ThemeMode {
  const value = document.documentElement.dataset.mode;
  return isThemeMode(value) ? value : defaultMode;
}

export function subscribeToMode(listener: () => void): () => void {
  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", listener);

  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

export function applyMode(mode: ThemeMode): void {
  const root = document.documentElement;
  root.dataset.mode = mode;

  try {
    localStorage.setItem(modeStorageKey, mode);
  } catch {
    // Storage can be unavailable, for example in private browsing.
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", themeColors[mode]);
  }

  window.dispatchEvent(new Event(changeEvent));
}
