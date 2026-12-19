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
