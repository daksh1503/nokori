"use client";

import { useCallback, useSyncExternalStore } from "react";

/** True on a screen lower than `height`: a small phone, a keyboard on the glass, a large zoom. */
export function useShortScreen(height: number): boolean {
  const media = `(max-height: ${height - 1}px)`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const query = window.matchMedia(media);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    [media],
  );
  const isShort = () => typeof window.matchMedia === "function" && window.matchMedia(media).matches;
  return useSyncExternalStore(subscribe, isShort, () => false);
}
