"use client";

import { useEffect, useRef } from "react";

import { corkTile } from "@/components/board-scene";
import { useNight } from "@/lib/movement";

/** The cork of the notice board: it fills what it lies in. */
export function Cork() {
  const ref = useRef<HTMLDivElement>(null);
  const night = useNight();
  useEffect(() => {
    const box = ref.current;
    // No layout engine (tests), no drawing.
    if (!box || typeof ResizeObserver === "undefined") return;
    const tile = corkTile();
    box.style.backgroundImage = `url(${tile.draw(night ? 1 : 0).toDataURL()})`;
    box.style.backgroundSize = `calc(var(--u) * ${tile.w})`;
  }, [night]);
  return <div ref={ref} className="dots size-full" />;
}
