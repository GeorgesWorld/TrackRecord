export const themeModes = ["dark", "light"] as const;

export type ThemeMode = (typeof themeModes)[number];

/** What the user picks. `auto` follows the operating system. */
export const themeSettings = ["light", "dark", "auto"] as const;

export type ThemeSetting = (typeof themeSettings)[number];

export const defaultMode: ThemeMode = "dark";

export const defaultSetting: ThemeSetting = "dark";

export const modeStorageKey = "tr-mode";

export const themeColors: Record<ThemeMode, string> = {
  dark: "#242424",
  light: "#f6f5ef",
};

export function isThemeMode(value: unknown): value is ThemeMode {
  return (
    typeof value === "string" &&
    (themeModes as readonly string[]).includes(value)
  );
}

export function isThemeSetting(value: unknown): value is ThemeSetting {
  return (
    typeof value === "string" &&
    (themeSettings as readonly string[]).includes(value)
  );
}

export function resolveMode(
  setting: ThemeSetting,
  prefersDark: boolean,
): ThemeMode {
  if (setting === "auto") return prefersDark ? "dark" : "light";
  return setting;
}
