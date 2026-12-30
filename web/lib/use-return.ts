"use client";

import { useEffect } from "react";

import { useCache } from "./query";

/** Calls `back` when the app comes into view again. `back` has to stay the same function. */
export function useReturn(back: () => void): void {
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "visible") back();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [back]);
}

/** Looking away for a moment asks for nothing. */
const AWAY_MS = 15_000;

const EVERYTHING = [
  "me",
  "jobs",
  "branches",
  "vacations",
  "limits",
  "shifts",
  "status",
  "calendar",
];

/**
 * The student may have changed something on another device: when they come back to
 * the app after a while, everything that is known is asked for again. A window that
 * stayed in sight beside the phone counts as left while another one had the focus.
 */
export function useRefreshOnReturn(): void {
  const cache = useCache();
  useEffect(() => {
    let leftAt: number | null = null;
    const look = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) {
        if (leftAt !== null && Date.now() - leftAt >= AWAY_MS) cache.invalidate(...EVERYTHING);
        leftAt = null;
      } else {
        leftAt ??= Date.now();
      }
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    window.addEventListener("blur", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
      window.removeEventListener("blur", look);
    };
  }, [cache]);
}
