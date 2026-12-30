import type { DashboardStatus, HoursLeft, Meter, OverStretch, Shift, Window } from "@/lib/api";
import { addDays } from "@/lib/dates";
import {
  runsIntoNextDay,
  byDate,
  comingShifts,
  decidingDays,
  hasStarted,
  isStandardLimit,
  leftKind,
} from "@/lib/facts";

/** A stretch over a limit, and whether a coming shift in it can still be given up. */
export type Trouble = { stretch: OverStretch; canFix: boolean };

const touches = (shift: Shift, from: string, to: string): boolean => {
  const spills = runsIntoNextDay(shift);
  return shift.date <= to && (spills ? addDays(shift.date, 1) : shift.date) >= from;
};

/** The first problem first. Without a shift that has not begun yet there is nothing to fix. */
export const troublesOf = (over: OverStretch[], shifts: Shift[], now: Date): Trouble[] =>
  [...over].sort(byDate).map((stretch) => ({
    stretch,
    canFix: shifts.some((s) => !hasStarted(s, now) && touches(s, stretch.from, stretch.to)),
  }));

/** Standard mode counts class days and all days apart; both matter only near a vacation. */
export function standardCaps(w: Window): { classDays: Meter; total: Meter } | null {
  const classDays = w.caps.find((c) => c.rule === "standard_class_day_cap");
  const total = w.caps.find((c) => c.rule === "standard_total_cap");
  const nearVacation = w.days.some((d) => d.kind === "vacation");
  return classDays && total && nearVacation ? { classDays, total } : null;
}

/**
 * The limit of the busiest 7 days, for the sentence that names both. Null when
 * the limit of one vacation day decides: then the 7 days have no one limit to name.
 */
export function busiestMeter(w: Window): Meter | null {
  const counts = w.totalMinutes > 0 && w.binding.rule !== "vacation_daily_cap";
  return counts ? w.binding : null;
}

/**
 * Standard mode allows more in 7 days that mix class and vacation days. That holds
 * only when the university counts the same way, so such an amount never stands alone.
 */
export function needsUniversity({ mode, today, currentWindow, outlook }: DashboardStatus): boolean {
  if (!isStandardLimit(mode, today.binding)) return false;
  if (currentWindow.start === today.windowStart) return currentWindow.isCrossover;
  const days = [...(currentWindow.days ?? []), ...(outlook ?? [])];
  const kinds = days
    .filter((d) => today.windowStart <= d.date && d.date <= today.windowEnd)
    .map((d) => d.kind);
  return new Set(kinds).size > 1;
}

/** The hour of the clock from which "today" is nearly over. */
const EVENING = 18;

/** Late in the day, time left today is room in the limit, not hours that are still to come. */
export function isLateToday(now: Date, timeZone: string): boolean {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" });
  return Number(hour.format(now)) >= EVENING;
}

/** The one strong button of the screen; everything else is wood. */
export type MainAction = "permit" | "job" | "fix" | "shift" | "check" | null;

export function mainAction(home: {
  isKnown: boolean;
  hasPermit: boolean;
  /** At least one that is not archived. */
  hasJobs: boolean;
  canFix: boolean;
  hasNextShift: boolean;
}): MainAction {
  if (!home.isKnown) return null;
  if (!home.hasPermit) return "permit";
  if (home.canFix) return "fix";
  if (!home.hasJobs) return "job";
  return home.hasNextShift ? "check" : "shift";
}

/** Whether this stretch says again what the sky says about today: the same days, the same amount. */
export const isTodaysAnswer = ({ worst, worstFrom, worstTo }: OverStretch, today: HoursLeft) => {
  const days = decidingDays(today);
  return (
    leftKind(today.binding) === "over" &&
    today.binding.remainingMinutes === worst.remainingMinutes &&
    days.from === worstFrom &&
    days.to === worstTo
  );
};

type Painted = { id: string; name: string; color: string; archived: boolean };

/** The notice board of the street has room for so many slips. */
const MOST_SLIPS = 4;

/**
 * What the street wears: a slip on the board for each of the next shifts, in the
 * colour of its job, and a shop's colour when the student works in one. `shifts`
 * is null while they are not known: then the board is bare.
 */
export function streetColors(jobs: readonly Painted[], shifts: Shift[] | null, now: Date) {
  const current = jobs.filter((j) => !j.archived);
  const colorOf = (kind: RegExp) => current.find((j) => kind.test(j.name))?.color;
  const coming = comingShifts(shifts ?? [], now).slice(0, MOST_SLIPS);
  return {
    // a colour that cannot be read becomes the neutral one (lib/pixel/px.ts)
    slips: coming.map((s) => jobs.find((j) => j.id === s.jobId)?.color ?? ""),
    konbini: colorOf(/kon ?bini|mart|lawson|eleven|コンビニ/i),
    noodles: colorOf(/ramen|noodle|udon|soba|ラーメン/i),
  };
}
