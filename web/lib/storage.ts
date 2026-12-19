/**
 * The only module allowed to touch browser storage (SPEC §14, enforced by
 * ESLint). It stores harmless UI preferences only, so nothing in here could
 * help someone take over an account or learn about the user.
 *
 * To add a key: it must be a UI preference that is safe to leak. Never a
 * token, secret, calendar feed URL, push subscription, API response,
 * personal data, AI result or image.
 */

export const PREFERENCES = {
  /** How the calendar colours shifts (SPEC §12). */
  calendarColourBy: ["branch", "job", "status", "custom"],
  /** The user dismissed the "Install app" prompt (SPEC §13). */
  installPromptDismissed: ["true"],
  /** The user paused the decorative background animations. */
  sceneMotion: ["paused"],
  /** Light or dark theme pinned in Settings; absent means "match device" (SPEC §9.1). */
  theme: ["light", "dark"],
} as const satisfies Record<string, readonly string[]>;

export type PreferenceKey = keyof typeof PREFERENCES;
export type PreferenceValue<K extends PreferenceKey> = (typeof PREFERENCES)[K][number];

const PREFIX = "nokori.pref.";

function store(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage disabled (privacy mode, blocked cookies)
  }
}

function isAllowed<K extends PreferenceKey>(key: K, value: unknown): value is PreferenceValue<K> {
  return (
    Object.hasOwn(PREFERENCES, key) && (PREFERENCES[key] as readonly unknown[]).includes(value)
  );
}

/** Reads a preference. Unknown, tampered or unreadable values return null. */
export function getPreference<K extends PreferenceKey>(key: K): PreferenceValue<K> | null {
  try {
    const value = store()?.getItem(PREFIX + key) ?? null;
    return isAllowed(key, value) ? value : null;
  } catch {
    return null;
  }
}

/** Saves a preference. Keys and values outside the allowlist are refused. */
export function setPreference<K extends PreferenceKey>(key: K, value: PreferenceValue<K>): void {
  if (!isAllowed(key, value)) {
    throw new Error(`storage: refusing to store ${String(key)}`);
  }
  try {
    store()?.setItem(PREFIX + key, value);
  } catch {
    // Storage full or disabled: preferences are optional.
  }
}

/** Removes a preference. */
export function removePreference(key: PreferenceKey): void {
  try {
    store()?.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}

/** Removes every Nokori preference (used on logout and account deletion). */
export function clearPreferences(): void {
  const s = store();
  if (!s) return;
  try {
    for (const key of Object.keys(PREFERENCES)) s.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}

/**
 * Runs inline in <head> before the first paint (app/[locale]/layout.tsx), so
 * a page never flashes the wrong theme. It is the one read outside the
 * functions above, and it stays inside the rules: it reads only the
 * allowlisted `theme` key and ignores any value but "light" or "dark".
 */
export const THEME_BOOT_SCRIPT = `(function(){var v=null;try{v=localStorage.getItem(${JSON.stringify(PREFIX + "theme")})}catch(e){}var d=v==="dark"||(v!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light"})()`;
