import type { DateString, Shift, TimeString } from "@/lib/api";
import { addDays, addMonths, monthGrid, sameMonth, startOfMonth, startOfWeek } from "@/lib/dates";
import { DAY, minuteOf, segmentsOn, type Segment } from "@/lib/track";

/*
 * Layout of the calendar (SPEC §9.2). It places days, bands and shifts on
 * screen and decides what a click means; it never adds up hours. Hours,
 * statuses and limits come from the API (the rules engine).
 */

export type View = "month" | "week";

/** What the calendar shows: a period (the one holding `anchor`) and a day in it. */
export type Place = { view: View; anchor: DateString; selected: DateString };

export type Move =
  | { type: "by"; periods: number }
  | { type: "today"; today: DateString }
  | { type: "select"; date: DateString }
  | { type: "view"; view: View };

export function movePlace(p: Place, m: Move, today: DateString): Place {
  switch (m.type) {
    case "by": {
      if (p.view === "week") {
        const by = 7 * m.periods;
        return { ...p, anchor: addDays(p.anchor, by), selected: addDays(p.selected, by) };
      }
      const anchor = addMonths(p.anchor, m.periods);
      return { ...p, anchor, selected: sameMonth(today, anchor) ? today : anchor };
    }
    case "today":
      return { ...p, anchor: m.today, selected: m.today };
    case "select":
      // Stay on the period unless the day isn't on screen.
      return {
        ...p,
        anchor: daysOf(p).includes(m.date) ? p.anchor : m.date,
        selected: m.date,
      };
    case "view":
      // The other view opens where you were looking.
      return { view: m.view, anchor: p.selected, selected: p.selected };
  }
}

/** The days on screen: 6 whole weeks, or 1. */
export function daysOf({ view, anchor }: Pick<Place, "view" | "anchor">): DateString[] {
  if (view === "month") return monthGrid(anchor);
  const monday = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * The dates to load for a place: always the month's whole grid, so switching
 * between month and week, or moving within the month, needs nothing new.
 * Shifts are read from a day earlier, for a night shift carrying on into it.
 */
export function rangeOf(anchor: DateString): {
  from: DateString;
  to: DateString;
  shiftsFrom: DateString;
} {
  const from = startOfWeek(startOfMonth(anchor));
  return { from, to: addDays(from, 41), shiftsFrom: addDays(from, -1) };
}

export type Run<T> = {
  value: T;
  /** Week row, from 0. */
  row: number;
  /** First and last column covered, 0–6. */
  from: number;
  to: number;
  /** False when the run carries on from the row above / into the row below. */
  starts: boolean;
  ends: boolean;
};

/**
 * Groups neighbouring days with the same value into runs, cut at the end of
 * each week row, so a band can be drawn as one piece across the days it
 * covers. `null` days are not part of any run.
 */
export function runs<T>(days: readonly DateString[], value: (d: DateString) => T | null): Run<T>[] {
  const out: Run<T>[] = [];
  const values = days.map(value);
  values.forEach((v, i) => {
    if (v === null) return;
    const col = i % 7;
    const last = out[out.length - 1];
    if (col > 0 && values[i - 1] === v && last) {
      last.to = col;
      last.ends = values[i + 1] !== v;
      return;
    }
    out.push({
      value: v,
      row: Math.floor(i / 7),
      from: col,
      to: col,
      starts: values[i - 1] !== v,
      ends: values[i + 1] !== v,
    });
  });
  return out;
}

/** Whether a shift is over at `minute` of `today` (both in the user's zone). */
export function isDone(
  s: Pick<Shift, "date" | "end" | "endsNextDay">,
  today: DateString,
  minute: number,
): boolean {
  const endDay = s.endsNextDay ? addDays(s.date, 1) : s.date;
  return endDay < today || (endDay === today && minuteOf(s.end) <= minute);
}

/** Whether everything on a day is behind you, so its hours are "worked", not "planned". */
export function dayDone(
  date: DateString,
  segments: readonly Segment[],
  today: DateString,
  minute: number,
): boolean {
  if (date !== today) return date < today;
  return segments.every((s) => s.to <= minute);
}

/** Minutes from midnight as "HH:MM"; the end of the day is "00:00". */
export function timeAt(minute: number): TimeString {
  const m = ((minute % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** The minute under a point `y` px down a day drawn `height` px tall, on a step. */
export function minuteAt(y: number, height: number, step: number): number {
  if (height <= 0) return 0;
  const m = Math.floor(((y / height) * DAY) / step) * step;
  return Math.min(DAY - step, Math.max(0, m));
}

export type Slot = { from: number; to: number };

/** The length offered when an empty time is clicked rather than dragged over. */
export const SLOT_LENGTH = 240;

/**
 * The free time a click at `minute` offers: SLOT_LENGTH long, but never past
 * midnight or into the next shift. Null when a shift is already there.
 */
export function slotAt(minute: number, segments: readonly Segment[], step: number): Slot | null {
  if (segments.some((s) => minute < s.to && minute + step > s.from)) return null;
  const next = Math.min(DAY, ...segments.filter((s) => s.from >= minute).map((s) => s.from));
  return { from: minute, to: Math.min(next, minute + SLOT_LENGTH) };
}

/** The time dragged over, from either end, stopping at the shifts around it. */
export function slotBetween(
  a: number,
  b: number,
  segments: readonly Segment[],
  step: number,
): Slot {
  const before = Math.max(0, ...segments.filter((s) => s.to <= a).map((s) => s.to));
  const after = Math.min(DAY, ...segments.filter((s) => s.from >= a + step).map((s) => s.from));
  return {
    from: Math.max(before, Math.min(a, b)),
    to: Math.min(after, Math.max(a, b) + step),
  };
}

/** Every day's pieces of shifts, by date. */
export function segmentsByDay(
  shifts: readonly Shift[],
  days: readonly DateString[],
): Map<DateString, Segment[]> {
  return new Map(days.map((d) => [d, segmentsOn(shifts, d)]));
}
