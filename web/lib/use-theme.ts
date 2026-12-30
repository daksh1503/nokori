"use client";

import { useSyncExternalStore } from "react";

import { subscribeTheme, type Theme } from "@/lib/theme";

const shown = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/** The theme on the page now, for colours that are worked out in script. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, shown, () => "dark");
}
