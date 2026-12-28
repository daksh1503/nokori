"use client";

import { useCallback, useSyncExternalStore } from "react";

import { getPreference, removePreference, setPreference } from "@/lib/storage";
import { subscribeTheme } from "@/lib/theme";

/*
 * Whether the town moves (docs/DESIGN.md section 8). Off when the student
 * switched it off (the allowlisted `sceneMotion` preference) or when the
 * device asks for less movement. No other module reads either of the two.
 */

const CHANGED = "nokori:scene-motion";
const REDUCE = "(prefers-reduced-motion: reduce)";

const isReduced = () =>
  typeof window.matchMedia === "function" && window.matchMedia(REDUCE).matches;
const isPaused = () => getPreference("sceneMotion") === "paused";

/** True when things may move now. For code outside React components. */
export const canMove = (): boolean => !isPaused() && !isReduced();

function subscribe(onChange: () => void) {
  const mq = typeof window.matchMedia === "function" ? window.matchMedia(REDUCE) : null;
  mq?.addEventListener("change", onChange);
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    mq?.removeEventListener("change", onChange);
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Puts the setting on <html>, where globals.css stops all CSS movement. */
export function applyMovement(): void {
  document.documentElement.dataset.motion = canMove() ? "on" : "off";
}

export type Movement = {
  /** Things move. */
  moving: boolean;
  /** The device asks for less movement: then there is nothing to switch. */
  reduced: boolean;
  setMoving: (on: boolean) => void;
};

export function useMovement(): Movement {
  const moving = useSyncExternalStore(subscribe, canMove, () => false);
  const reduced = useSyncExternalStore(subscribe, isReduced, () => false);
  const setMoving = useCallback((on: boolean) => {
    if (on) removePreference("sceneMotion");
    else setPreference("sceneMotion", "paused");
    applyMovement();
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return { moving, reduced, setMoving };
}

const isDark = () => document.documentElement.dataset.theme === "dark";

/** Night in the town: the dark theme, whether picked or from the device. */
export function useNight(): boolean {
  return useSyncExternalStore(subscribeTheme, isDark, () => false);
}
