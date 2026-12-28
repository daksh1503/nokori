/* eslint-disable no-restricted-properties -- these tests inspect raw storage */
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeSwitch } from "@/components/theme-switch";
import { THEME_BOOT_SCRIPT } from "@/lib/storage";
import {
  THEME_COLORS,
  applyTheme,
  readThemeChoice,
  resolveTheme,
  saveThemeChoice,
  type ThemeChoice,
} from "@/lib/theme";
import messages from "@/messages/en.json";

const KEY = "nokori.pref.theme";
let deviceDark = false;

beforeEach(() => {
  deviceDark = false;
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("dark") && deviceDark,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  window.localStorage.clear();
  const root = document.documentElement;
  delete root.dataset.theme;
  root.style.colorScheme = "";
  document.head.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("resolveTheme", () => {
  it.each<[ThemeChoice, boolean, "light" | "dark"]>([
    ["system", false, "light"],
    ["system", true, "dark"],
    ["light", true, "light"],
    ["dark", false, "dark"],
  ])("%s with the device dark=%s shows %s", (choice, dark, want) => {
    expect(resolveTheme(choice, dark)).toBe(want);
  });
});

describe("theme choice", () => {
  it("is 'system' when nothing, or something tampered, is saved", () => {
    expect(readThemeChoice()).toBe("system");
    window.localStorage.setItem(KEY, "<script>");
    expect(readThemeChoice()).toBe("system");
  });

  it("saves Light or Dark and puts it on the page and the browser bar", () => {
    document.head.innerHTML = '<meta name="theme-color" content=THEME_COLORS.light>';
    saveThemeChoice("dark");
    expect(window.localStorage.getItem(KEY)).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(document.querySelector("meta")!.getAttribute("content")).toBe(THEME_COLORS.dark);
  });

  it("forgets the choice for 'match device' and follows the device", () => {
    saveThemeChoice("light");
    deviceDark = true;
    saveThemeChoice("system");
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(document.documentElement.dataset.theme).toBe("dark");
    deviceDark = false;
    expect(applyTheme("system")).toBe("light");
  });
});

describe("THEME_BOOT_SCRIPT", () => {
  // Runs the script the way the browser does, from the exact string we ship.
  // eslint-disable-next-line no-new-func
  const boot = () => new Function(THEME_BOOT_SCRIPT)();

  it.each<[string | null, boolean, "light" | "dark"]>([
    [null, false, "light"],
    [null, true, "dark"],
    ["light", true, "light"],
    ["dark", false, "dark"],
    ["tampered", true, "dark"],
    ["tampered", false, "light"],
  ])("saved %s with the device dark=%s paints %s", (saved, dark, want) => {
    if (saved) window.localStorage.setItem(KEY, saved);
    deviceDark = dark;
    boot();
    expect(document.documentElement.dataset.theme).toBe(want);
    expect(document.documentElement.style.colorScheme).toBe(want);
  });

  it("reads only the allowlisted theme key", () => {
    expect(THEME_BOOT_SCRIPT.match(/getItem\(([^)]*)\)/g)).toEqual([`getItem("${KEY}")`]);
    expect(THEME_BOOT_SCRIPT).not.toMatch(/setItem|cookie|fetch/);
  });
});

describe("ThemeSwitch", () => {
  const wrap = (compact = false) =>
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ThemeSwitch compact={compact} />
      </NextIntlClientProvider>,
    );

  it("offers Match device, Light and Dark as a radio group and applies the pick", () => {
    wrap();
    expect(screen.getByRole("group", { name: "Theme" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Match device" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(KEY)).toBe("dark");
  });

  it("keeps the names for screen readers when only icons show", () => {
    wrap(true);
    for (const name of ["Match device", "Light", "Dark"]) {
      expect(screen.getByRole("radio", { name })).toBeInTheDocument();
    }
    expect(screen.queryByText("Light", { selector: ":not(.sr-only)" })).toBeNull();
  });
});
