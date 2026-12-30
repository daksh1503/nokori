import type {
  DateString,
  Meter,
  Shift,
  ShiftCheck,
  ShiftCheckInput,
  ShiftIssue,
  TimeString,
} from "@/lib/api";
import { addDays, addMinutesToTime, isValidTime, spanMinutes, todayIn } from "@/lib/dates";

/*
 * What may be asked, and which of the engine's answers is shown. Nothing here
 * works out hours: times of the clock are compared, amounts are only picked.
 */

export type Question = {
  date: DateString;
  start: TimeString;
  end: TimeString;
  breakMinutes: number;
};

/** What a form holds as a question. A break that is no number becomes NaN. */
export const questionOf = (
  v: Omit<Question, "breakMinutes"> & { breakMinutes: string },
): Question => ({
  date: v.date,
  start: v.start,
  end: v.end,
  breakMinutes: /^\d*$/.test(v.breakMinutes) ? Number(v.breakMinutes) : NaN,
});

/** A moment on the student's own clock. */
export type Moment = { date: DateString; time: TimeString };

export function momentIn(timeZone: string, now: Date): Moment {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return { date: todayIn(timeZone, now), time };
}

const isBefore = (a: Moment, b: Moment) => a.date + a.time < b.date + b.time;

/** An end at or before the start is on the next day. */
export const endsNextDay = (q: Pick<Question, "start" | "end">): boolean =>
  isValidTime(q.start) && isValidTime(q.end) && q.end < q.start;

export const hasBegun = (q: Question, now: Moment): boolean =>
  isBefore({ date: q.date, time: q.start }, now);

/** A time nobody can answer: something is missing or cannot be meant. */
export type Doubt = "unfinished" | "same" | "badBreak" | "break";

export function doubtOf(q: Question): Doubt | null {
  if (!q.date || !isValidTime(q.start) || !isValidTime(q.end)) return "unfinished";
  if (!Number.isInteger(q.breakMinutes) || q.breakMinutes < 0) return "badBreak";
  if (q.start === q.end) return "same";
  if (spanMinutes(q.start, q.end) <= q.breakMinutes) return "break";
  return null;
}

/** Longer than this is more often a slip of the finger than a shift. */
const LONG_MINUTES = 16 * 60;
export const isLong = (q: Question): boolean =>
  doubtOf(q) === null && spanMinutes(q.start, q.end) > LONG_MINUTES;

/** The day, the times and the break of a saved shift, which the engine has counted already. */
export const isSameTime = (q: Question, shift: Shift): boolean =>
  q.date === shift.date &&
  q.start === shift.start &&
  q.end === shift.end &&
  q.breakMinutes === shift.breakMinutes;

/** The day a form opens on: the one asked for, or the first on which this start is still to come. */
export function openingDay(asked: DateString, start: TimeString, now: Moment): DateString {
  if (asked) return asked;
  return start < now.time ? addDays(now.date, 1) : now.date;
}

export type Verdict = "overlap" | "no" | "risky" | "yes";

/**
 * An issue that costs something. A shift of exactly maxSafeMinutes is listed as
 * "caution" with 0 minutes into the buffer: the buffer is still whole, and it is
 * the length that Home and the calendar promise.
 */
const counts = (i: ShiftIssue) => i.status === "over" || i.intoBufferMinutes > 0;

/** "Yes" only when the check is safe, the buffer stays whole and nothing overlaps. */
export function verdictOf(check: ShiftCheck): Verdict {
  if (check.overlaps.length) return "overlap";
  if (!check.safe || check.issues.some((i) => i.status === "over")) return "no";
  return check.issues.some(counts) ? "risky" : "yes";
}

const isDaily = (i: ShiftIssue) => i.rule === "vacation_daily_cap";

/**
 * The issues worth a sentence: the worst one and, so that no problem stays
 * hidden, the worst of the other kind (a vacation day, or 7 days) when that is
 * over its limit too. Windows that overlap each other are never listed.
 */
export function mainIssues(check: ShiftCheck): ShiftIssue[] {
  const status = check.issues.some((i) => i.status === "over") ? "over" : "caution";
  const sorted = check.issues
    .filter((i) => i.status === status && counts(i))
    .sort((a, b) => a.remainingMinutes - b.remainingMinutes);
  const worst = sorted[0];
  if (!worst) return [];
  const other = sorted.find((i) => isDaily(i) !== isDaily(worst));
  return other ? [worst, other] : [worst];
}

/** One limit, with the days it counts: what a sentence needs. */
export type Counted = Pick<Meter, "rule" | "date" | "usedMinutes" | "capMinutes"> &
  Pick<ShiftIssue, "windowStart" | "windowEnd">;

/** The limit that a "yes" names: the nearest one of the busiest 7 days around the shift. */
export function nearestLimit({ busiestAfter: w }: ShiftCheck): Counted {
  const nearest = w.caps
    .filter((m) => m.rule !== "vacation_daily_cap")
    .sort((a, b) => a.remainingMinutes - b.remainingMinutes)[0];
  return { ...(nearest ?? w.binding), windowStart: w.start, windowEnd: w.end };
}

const QUARTER = 15;
const SHORTEST_OFFER = 60;

/**
 * The same shift, ended early enough to keep the buffer, on a quarter of an
 * hour. It is only a question: ask the engine before offering it.
 */
export function shorterQuestion(q: ShiftCheckInput, check: ShiftCheck): ShiftCheckInput | null {
  const verdict = verdictOf(check);
  if (verdict === "yes" || verdict === "overlap") return null;
  const minutes = Math.floor(check.maxSafeMinutes / QUARTER) * QUARTER;
  if (minutes < SHORTEST_OFFER || minutes >= check.proposedMinutes) return null;
  return { ...q, end: addMinutesToTime(q.start, minutes + (q.breakMinutes ?? 0)) };
}
