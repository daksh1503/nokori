import { getPreference, removePreference, setPreference } from "@/lib/storage";

/*
 * Light / dark theme (SPEC §9.1). The page follows the device unless the
 * user pins a theme in Settings. THEME_BOOT_SCRIPT (lib/storage.ts) applies
 * the saved choice before the first paint; this module keeps it in step
 * afterwards. No React here, so server components can import the colours.
 */

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

/** Browser bar colours, matching --background in app/globals.css. */
export const THEME_COLORS: Record<Theme, string> = { light: "#fbfbfa", dark: "#0d0f11" };

const DARK_QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

function deviceIsDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(DARK_QUERY).matches
    : false;
}

/** The theme a choice shows, given whether the device is in dark mode. */
export function resolveTheme(choice: ThemeChoice, deviceDark: boolean): Theme {
  if (choice === "system") return deviceDark ? "dark" : "light";
  return choice;
}

/** The saved choice; "system" when nothing (or something invalid) is saved. */
export function readThemeChoice(): ThemeChoice {
  return getPreference("theme") ?? "system";
}

/** Puts a choice on the page: the data-theme attribute, form controls and the browser bar. */
export function applyTheme(choice: ThemeChoice): Theme {
  const theme = resolveTheme(choice, deviceIsDark());
  if (typeof document === "undefined") return theme;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((m) => (m.content = THEME_COLORS[theme]));
  return theme;
}

/** Saves a choice (or forgets it, for "system") and applies it everywhere. */
export function saveThemeChoice(choice: ThemeChoice): void {
  if (choice === "system") removePreference("theme");
  else setPreference("theme", choice);
  applyTheme(choice);
  listeners.forEach((l) => l());
}

/**
 * Subscribes to choice changes in this tab and in other tabs, and to the
 * device switching between light and dark while the choice is "system".
 * Returns the unsubscribe function.
 */
export function subscribeTheme(onChange: () => void): () => void {
  listeners.add(onChange);
  const media = typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
  const sync = () => {
    applyTheme(readThemeChoice());
    onChange();
  };
  media?.addEventListener("change", sync);
  window.addEventListener("storage", sync);
  return () => {
    listeners.delete(onChange);
    media?.removeEventListener("change", sync);
    window.removeEventListener("storage", sync);
  };
}
