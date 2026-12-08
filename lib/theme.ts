export const themeModes = ["dark", "light"] as const;

export type ThemeMode = (typeof themeModes)[number];

export const defaultMode: ThemeMode = "dark";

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
