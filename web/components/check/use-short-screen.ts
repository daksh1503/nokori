"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * True on a screen lower than `height`: a small phone, a keyboard on the glass, a
 * large zoom. The heights are for text of the usual size; larger text needs more.
 * Wide screens (from 1000px) can have a height of their own.
 */
export function useShortScreen(height: number, wideHeight = height): boolean {
  const upTo = (px: number) => `(max-height: ${(px - 1) / 16}em)`;
  const media = `(max-width: 999px) and ${upTo(height)}, (min-width: 1000px) and ${upTo(wideHeight)}`;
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
