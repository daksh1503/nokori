"use client";

import { useCallback, useSyncExternalStore } from "react";

import { readThemeChoice, saveThemeChoice, subscribeTheme, type ThemeChoice } from "@/lib/theme";

/** The saved choice of day or night, kept in step with other tabs and the device. */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribeTheme, readThemeChoice, () => "system" as const);
  const set = useCallback((c: ThemeChoice) => saveThemeChoice(c), []);
  return [choice, set];
}
