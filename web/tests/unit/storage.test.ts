/* eslint-disable no-restricted-properties -- these tests inspect raw storage */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PREFERENCES,
  clearPreferences,
  getPreference,
  removePreference,
  setPreference,
  type PreferenceKey,
} from "@/lib/storage";

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("storage allowlist", () => {
  it("round-trips an allowed preference under the nokori prefix", () => {
    setPreference("calendarColourBy", "job");
    expect(getPreference("calendarColourBy")).toBe("job");
    expect(window.localStorage.getItem("nokori.pref.calendarColourBy")).toBe("job");
  });

  it.each([
    ["unknown key", "sessionToken", "abc"],
    ["disallowed value", "calendarColourBy", "https://evil.example"],
    ["prototype key", "__proto__", "x"],
  ])("refuses to store a %s", (_name, key, value) => {
    expect(() => setPreference(key as PreferenceKey, value as never)).toThrow(/refusing/);
    expect(window.localStorage.length).toBe(0);
  });

  it("ignores a tampered stored value", () => {
    window.localStorage.setItem("nokori.pref.calendarColourBy", "<script>");
    expect(getPreference("calendarColourBy")).toBeNull();
  });

  it("returns null when nothing is stored", () => {
    expect(getPreference("installPromptDismissed")).toBeNull();
  });

  it("works when storage throws (privacy mode)", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => setPreference("calendarColourBy", "job")).not.toThrow();
    expect(getPreference("calendarColourBy")).toBeNull();
  });

  it("remove and clear delete only Nokori preferences", () => {
    window.localStorage.setItem("other-app", "keep");
    setPreference("calendarColourBy", "status");
    setPreference("installPromptDismissed", "true");
    removePreference("calendarColourBy");
    expect(getPreference("calendarColourBy")).toBeNull();
    clearPreferences();
    expect(getPreference("installPromptDismissed")).toBeNull();
    expect(window.localStorage.getItem("other-app")).toBe("keep");
  });

  it("allowlist contains no sensitive-looking keys", () => {
    for (const key of Object.keys(PREFERENCES)) {
      expect(key).not.toMatch(/token|secret|session|auth|email|feed|url|pay|key|password/i);
    }
  });
});
