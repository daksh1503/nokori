import type { DateString, Shift, TimeString } from "@/lib/api";
import { daysBetween } from "@/lib/dates";
import { DAY, minuteOf } from "@/lib/track";

/*
 * The strip in the shift sheets (SPEC §9.1): a day from midnight to midnight,
 * plus the next morning, so a night shift is one unbroken block. This turns
 * dragging into times; it never adds up hours or judges limits.
 */

/** The strip runs to 08:00 the next morning. */
export const STRIP = DAY + 8 * 60;
/** Dragging moves in quarter hours. */
export const STEP = 15;
/** The shortest shift that can be dragged. */
export const SHORTEST = 15;
/** The longest: a full day would read as "ends when it starts". */
export const LONGEST = DAY - STEP;
/** A shift belongs to the day it starts on. */
const LAST_START = DAY - STEP;

/** Minutes from the day's midnight; `to` passes 1440 for a night shift. */
export type Span = { from: number; to: number };
export type Grip = "start" | "end" | "move";

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const snap = (minute: number) => Math.round(minute / STEP) * STEP;

/** An end at or before the start is the next day, as everywhere in Nokori. */
export function spanOf(start: TimeString, end: TimeString): Span {
  const from = minuteOf(start);
  const to = minuteOf(end);
  return { from, to: to <= from ? to + DAY : to };
}

const hhmm = (minute: number): TimeString => {
  const m = ((minute % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export const timesOf = (s: Span) => ({ start: hhmm(s.from), end: hhmm(s.to) });

/**
 * Where a span ends up when one end, or the whole block, is dragged by
 * `delta` minutes from where it was picked up. The dragged edge lands on a
 * quarter hour; moving the block keeps its exact length.
 */
export function dragSpan(origin: Span, grip: Grip, delta: number): Span {
  const { from, to } = origin;
  if (grip === "start") {
    const lo = Math.max(0, to - LONGEST);
    const hi = Math.min(LAST_START, to - SHORTEST);
    return { from: clamp(snap(from + delta), lo, hi), to };
  }
  if (grip === "end") {
    const hi = Math.min(from + LONGEST, STRIP);
    return { from, to: clamp(snap(to + delta), from + SHORTEST, hi) };
  }
  const length = to - from;
  // A long shift that already runs off the strip may stay where it is.
  const hi = Math.max(from, Math.min(LAST_START, STRIP - length));
  const next = clamp(snap(from + delta), 0, hi);
  return { from: next, to: next + length };
}

export type Placed = Span & { shift: Shift };

/** Saved shifts that fall on the strip of `date`, cut to its edges. */
export function placeShifts(shifts: readonly Shift[], date: DateString, except?: string): Placed[] {
  return shifts
    .filter((s) => s.id !== except)
    .map((shift) => {
      const base = daysBetween(date, shift.date) * DAY;
      const from = base + minuteOf(shift.start);
      const to = base + minuteOf(shift.end) + (shift.endsNextDay ? DAY : 0);
      return { shift, from: Math.max(0, from), to: Math.min(STRIP, to) };
    })
    .filter((p) => p.to > p.from)
    .sort((a, b) => a.from - b.from);
}

/** Where `a` and `b` cover each other on the strip, if they do. */
export function shared(a: Span, b: Span): Span | undefined {
  const from = Math.max(a.from, b.from);
  const to = Math.min(a.to, b.to);
  return to > from ? { from, to } : undefined;
}

/** A minute as a percentage of the strip. */
export const along = (minute: number) => `${Math.round((minute / STRIP) * 1e5) / 1e3}%`;
