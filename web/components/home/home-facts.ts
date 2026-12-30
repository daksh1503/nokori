import type { HoursLeft, Meter, OverStretch, Shift, Window } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { byDate, decidingDays, hasStarted, leftKind } from "@/lib/facts";
import type { StreetColors } from "@/lib/pixel/model";

/** A stretch over a limit, and whether a coming shift in it can still be given up. */
export type Trouble = { stretch: OverStretch; canFix: boolean };

const touches = (shift: Shift, from: string, to: string): boolean => {
  const spills = shift.endsNextDay && shift.end !== "00:00";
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

/** The one strong button of the screen; everything else is wood. */
export type MainAction = "permit" | "job" | "fix" | "shift" | "check" | null;

export function mainAction(home: {
  isKnown: boolean;
  hasPermit: boolean;
  hasJobs: boolean;
  canFix: boolean;
  hasNextShift: boolean;
}): MainAction {
  if (!home.isKnown) return null;
  if (!home.hasPermit) return "permit";
  if (!home.hasJobs) return "job";
  if (home.canFix) return "fix";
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

type Painted = { name: string; color: string; archived: boolean };

/** Which saved colours the street wears: the slips, and a shop when the student works in one. */
export function streetColors(jobs: readonly Painted[]): StreetColors & { noodles?: string } {
  const current = jobs.filter((j) => !j.archived);
  const colorOf = (kind: RegExp) => current.find((j) => kind.test(j.name))?.color;
  return {
    slips: current.map((j) => j.color),
    konbini: colorOf(/kon ?bini|mart|lawson|eleven|コンビニ/i),
    noodles: colorOf(/ramen|noodle|udon|soba|ラーメン/i),
  };
}
