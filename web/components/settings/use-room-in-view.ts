"use client";

import { useEffect, useRef, type RefObject } from "react";

import { canMove } from "@/lib/movement";
import { WIDE_FROM } from "@/lib/pixel/stage";

import { extentOf, type Thing } from "./things";

/** As the box rises (globals.css, --t-move). */
const STEPS = 7;
const STEP_MS = 37;
/** At least this share of the window stays free above the box. */
const LEAST_FREE = 0.2;
const MARGIN = 8;

/** The room above the box on phones, in CSS: as much as the thing and its signs need. */
export function freeAbove(thing: Thing): string {
  const { top, bottom } = extentOf(thing);
  return `max(${LEAST_FREE * 100}dvh, var(--u) * ${bottom - top} + ${MARGIN * 2}px)`;
}

/** Moves the page in steps, like everything in the town. Returns the way to stop it. */
function glideTo(y: number): () => void {
  const from = window.scrollY;
  if (!canMove() || Math.abs(y - from) < 1) {
    window.scrollTo(0, y);
    return () => {};
  }
  let step = 0;
  const timer = window.setInterval(() => {
    step += 1;
    window.scrollTo(0, from + ((y - from) * step) / STEPS);
    if (step === STEPS) window.clearInterval(timer);
  }, STEP_MS);
  return () => window.clearInterval(timer);
}

/**
 * On phones the box covers the foot of the window: the page moves, no more than it
 * must, until the thing stands above it, and back again when the box is gone. When
 * the box grows, the thing makes way again. In a wide room the box stands beside
 * the thing and nothing has to move.
 */
export function useRoomInView({
  room,
  open,
  unit,
  boxHeight,
}: {
  room: RefObject<HTMLElement | null>;
  open: Thing | null;
  unit: number | null;
  /** Null until the box is there. */
  boxHeight: number | null;
}): void {
  const before = useRef<number | null>(null);
  useEffect(() => {
    if (!open) {
      const back = before.current;
      before.current = null;
      return back === null ? undefined : glideTo(back);
    }
    if (!room.current || !unit || !boxHeight || window.innerWidth >= WIDE_FROM) return;
    const { top, bottom } = extentOf(open);
    const start = room.current.getBoundingClientRect().top + window.scrollY;
    const goal = placeFor({
      top: start + unit * top - MARGIN,
      bottom: start + unit * bottom + MARGIN,
      free: window.innerHeight - boxHeight,
      now: window.scrollY,
    });
    if (goal === window.scrollY) return;
    before.current ??= window.scrollY;
    return glideTo(goal);
  }, [room, open, unit, boxHeight]);
}

/** Where the page has to stand so that top to bottom is in the free part of the window. */
export function placeFor(o: { top: number; bottom: number; free: number; now: number }): number {
  const least = o.bottom - o.free;
  return Math.max(0, Math.round(Math.max(least, Math.min(o.now, o.top))));
}
