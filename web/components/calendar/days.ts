import type { CalendarRange, DateString, HoursLeft, OverStretch, Shift } from "@/lib/api";
import type { ShiftChange } from "@/components/sheets";
import { addDays, daysBetween, startOfWeek } from "@/lib/dates";
import { runsIntoNextDay, byDate, decidingDays } from "@/lib/facts";

/* Which days the calendar loads and shows. No hours are worked out here. */

/** The API answers for at most so many days at once, and whole weeks that fit into one question. */
const CALENDAR_DAYS = { most: 62, chunk: 56 };
const SHIFT_DAYS = { most: 400, chunk: 392 };
/** A limit counts 7 days in a row; only a vacation day over its own limit is a stretch by itself. */
const WINDOW_DAYS = 7;

export type Days = { from: DateString; to: DateString };

/** Cuts a long range into questions the calendar API accepts. */
export const questionsFor = (days: Days): Days[] => cut(days, CALENDAR_DAYS);

/** The same for the list of shifts, which takes a longer range. */
export const questionsForShifts = (days: Days): Days[] => cut(days, SHIFT_DAYS);

function cut({ from, to }: Days, size: typeof CALENDAR_DAYS): Days[] {
  if (daysBetween(from, to) < size.most) return [{ from, to }];
  const end = addDays(from, size.chunk - 1);
  return [{ from, to: end }, ...cut({ from: addDays(end, 1), to }, size)];
}

const isOneDay = (s: Days): boolean => s.from === s.to;

/**
 * Whether two stretches are the same problem: at least one 7 days in a row lies in
 * both. Two problems can share days without that ("1h over, 9–15 Jan" and "2h
 * over, 13–19 Jan"), and then each is put right on its own.
 */
export function isSameProblem(a: Days, b: Days): boolean {
  if (isOneDay(a) || isOneDay(b)) return a.from === b.from && a.to === b.to;
  const lastStart = (s: Days) => addDays(s.to, 1 - WINDOW_DAYS);
  return a.from <= lastStart(b) && b.from <= lastStart(a);
}

/**
 * Puts the answers for neighbouring ranges together. A stretch over the limit
 * that lies across the border is in both answers, each with its own part: it
 * becomes one stretch again, with the worse of the two amounts as it was sent.
 */
export function joinAnswers(answers: CalendarRange[]): CalendarRange {
  const over: OverStretch[] = [];
  for (const s of answers.flatMap((a) => a.over)) {
    const k = over.findIndex((o) => isSameProblem(o, s));
    if (k < 0) over.push(s);
    else over[k] = joinStretch(over[k]!, s);
  }
  return { days: answers.flatMap((a) => a.days), over: over.sort(byDate) };
}

function joinStretch(a: OverStretch, b: OverStretch): OverStretch {
  const worse = b.worst.remainingMinutes < a.worst.remainingMinutes ? b : a;
  return {
    ...worse,
    from: a.from < b.from ? a.from : b.from,
    to: a.to > b.to ? a.to : b.to,
  };
}

export const holds = (days: Days, date: DateString): boolean =>
  days.from <= date && date <= days.to;

export const touches = (a: Days, b: Days): boolean => a.from <= b.to && b.from <= a.to;

/** The stretch a link names by its worst days, or else the first one that holds the day. */
export const askedStretch = (
  over: OverStretch[],
  from: DateString,
  to: DateString | null,
): OverStretch | undefined =>
  over.find((s) => s.worstFrom === from && s.worstTo === to) ?? over.find((s) => holds(s, from));

/** The stretch that is being fixed, as it is now: its dates may have changed. */
export const liveStretch = (over: OverStretch[], days: Days): OverStretch | undefined =>
  over.find((s) => s.from === days.from && s.to === days.to) ??
  over.find((s) => isSameProblem(s, days));

/**
 * The first week on the map: the week of the asked day, or an earlier one if
 * the trouble that day lies in, or the 7 days that decide it, began before it.
 */
export function firstWeek(
  day: DateString,
  over: OverStretch[],
  left: HoursLeft | null | undefined,
): DateString {
  const starts = over.filter((s) => holds(s, day)).map((s) => s.from);
  if (left) starts.push(decidingDays(left).from);
  return startOfWeek([day, ...starts].sort()[0]!);
}

/** The shifts given up so far: a removed one comes in, and one that Undo brought back goes out. */
export function removedAfter(removed: Shift[], { kind, shift }: ShiftChange): Shift[] {
  const others = removed.filter((s) => s.jobId !== shift.jobId || s.startAt !== shift.startAt);
  return kind === "removed" ? [...others, shift] : others;
}

export const shiftsOf = (shifts: Shift[], date: DateString): Shift[] =>
  shifts.filter((s) => s.date === date).sort((a, b) => a.startAt.localeCompare(b.startAt));

/** Shifts of the day before that run past midnight into this day. */
export const lateShiftsInto = (shifts: Shift[], date: DateString): Shift[] => {
  const before = addDays(date, -1);
  return shifts.filter((s) => s.date === before && runsIntoNextDay(s));
};

/** The saved shift is not back from the server yet. */
export const isPending = (shift: { id: string }): boolean => shift.id.startsWith("pending-");
