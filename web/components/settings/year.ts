import type { DateString, VacationPeriod } from "@/lib/api";
import { addDays, addMonths, daysBetween } from "@/lib/dates";

/*
 * Where vacation periods sit in a Japanese academic year (April to March).
 * It only places dates on a drawing; which days are vacation days for the
 * limits is decided by the rules engine.
 */

type Period = Pick<VacationPeriod, "startDate" | "endDate">;

/** 1 April of the academic year a date falls in. */
export function academicYear(date: DateString): DateString {
  const year = Number(date.slice(0, 4));
  return `${Number(date.slice(5, 7)) >= 4 ? year : year - 1}-04-01`;
}

/** This academic year, and the next one when a period reaches into it. */
export function yearsToShow(today: DateString, periods: readonly Period[]): DateString[] {
  const current = academicYear(today);
  const next = addMonths(current, 12);
  const after = addMonths(current, 24);
  return periods.some((p) => p.endDate >= next && p.startDate < after)
    ? [current, next]
    : [current];
}

/** The 12 months of the academic year starting on `start`. */
export function monthsOf(start: DateString): DateString[] {
  return Array.from({ length: 12 }, (_, i) => addMonths(start, i));
}

export type Place = { left: number; width: number };

/** Percentages for the days from..to (inclusive) of that year; null when none fall in it. */
export function placeIn(start: DateString, from: DateString, to: DateString): Place | null {
  const last = addDays(addMonths(start, 12), -1);
  if (to < from || to < start || from > last) return null;
  const total = daysBetween(start, last) + 1;
  const a = Math.max(0, daysBetween(start, from));
  const b = Math.min(total, daysBetween(start, to) + 1);
  return { left: (a / total) * 100, width: ((b - a) / total) * 100 };
}

export type When = { kind: "now" | "past" } | { kind: "future"; days: number };

/** Whether a period is on, over, or how many days away it is. */
export function whenIs(today: DateString, p: Period): When {
  if (p.endDate < today) return { kind: "past" };
  if (p.startDate <= today) return { kind: "now" };
  return { kind: "future", days: daysBetween(today, p.startDate) };
}
