"use client";

import { useEffect, useRef } from "react";

import { useNight } from "@/lib/movement";
import type { Pic } from "@/lib/pixel/px";

/**
 * A small drawing inside HTML, on the same dots as the scene around it.
 * Decoration only: the words beside it say what it is.
 */
export function Sprite({
  pic,
  flip = false,
  lit = false,
  className = "",
}: {
  /** Makes the drawing; the ones in lib/pixel are made once and kept. */
  pic: () => Pic;
  flip?: boolean;
  /** Stands in the light at night, so it keeps its colours of the day. */
  lit?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const night = useNight();
  useEffect(() => {
    const canvas = ref.current;
    // No layout engine (tests), no drawing.
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const p = pic();
    const picture = p.draw(night && !lit ? 1 : 0);
    canvas.width = p.w;
    canvas.height = p.h;
    canvas.style.width = `calc(var(--u) * ${p.w})`;
    canvas.style.height = `calc(var(--u) * ${p.h})`;
    canvas.getContext("2d")?.drawImage(picture, 0, 0);
  }, [pic, night, lit]);
  return (
    <canvas
      ref={ref}
      width={0}
      height={0}
      aria-hidden="true"
      className={`shrink-0 ${flip ? "-scale-x-100" : ""} ${className}`}
    />
  );
}
