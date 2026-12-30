/**
 * Calendar-date helpers. Dates travel as "YYYY-MM-DD" strings in the user's
 * time zone (the API already converted them), so they are handled as plain
 * UTC dates here: no local-time surprises, whatever zone the browser is in.
 */
import type { DateString } from "./api";

export function parseDate(d: DateString): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, day!));
}

export function toDateString(d: Date): DateString {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: DateString, n: number): DateString {
  const x = parseDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return toDateString(x);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: DateString, b: DateString): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(d: DateString): number {
  return parseDate(d).getUTCDay();
}

/** Monday of the week containing d. */
export function startOfWeek(d: DateString): DateString {
  return addDays(d, -((weekday(d) + 6) % 7));
}

export function startOfMonth(d: DateString): DateString {
  return `${d.slice(0, 7)}-01`;
}

export function addMonths(d: DateString, n: number): DateString {
  const x = parseDate(startOfMonth(d));
  x.setUTCMonth(x.getUTCMonth() + n);
  return toDateString(x);
}

/** The 6-week grid (Monday first) that shows the month containing d. */
export function monthGrid(d: DateString): DateString[] {
  const first = startOfWeek(startOfMonth(d));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

export function sameMonth(a: DateString, b: DateString): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** An Intl formatter, made once: making one is slow and a month needs hundreds. */
export function dateFormat(locale: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale} ${JSON.stringify(opts)}`;
  let made = formatters.get(key);
  if (!made) formatters.set(key, (made = new Intl.DateTimeFormat(locale, opts)));
  return made;
}

/** Today's date in an IANA time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): DateString {
  const parts = dateFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts;
}

/** Formats a date string with Intl, treating it as a calendar day. */
export function formatDate(
  locale: string,
  d: DateString,
  opts: Intl.DateTimeFormatOptions,
): string {
  return dateFormat(locale, { ...opts, timeZone: "UTC" }).format(parseDate(d));
}

/** Minutes between two "HH:MM" times; an end at or before the start is the next day. */
export function spanMinutes(start: string, end: string): number {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const diff = toMin(end) - toMin(start);
  return diff > 0 ? diff : diff + 24 * 60;
}

/** "HH:MM" plus minutes, wrapping past midnight. */
export function addMinutesToTime(t: string, minutes: number): string {
  const total =
    (((Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** A real calendar date as "YYYY-MM-DD". A date field can also hold "20266-12-28". */
export function isValidDate(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < "1900") return false;
  const x = parseDate(d);
  return !Number.isNaN(x.getTime()) && toDateString(x) === d;
}

export function isValidTime(t: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}
