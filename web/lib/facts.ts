import type {
  CalendarDay,
  DateString,
  HoursLeft,
  Job,
  LimitMode,
  Meter,
  OverStretch,
  Shift,
  VacationPeriod,
} from "./api";
import { addDays, daysBetween } from "./dates";
import type { TownDay } from "./pixel/model";

/*
 * Chooses which of the rules engine's answers a screen shows. Nothing here
 * works out hours: every amount is a field of the API, only looked up.
 */

/** Whether a shift has hours of work on the day after it began; one until 00:00 has none. */
export const runsIntoNextDay = (s: Pick<Shift, "end" | "endsNextDay">): boolean =>
  s.endsNextDay && s.end !== "00:00";

/** The letter of a job on its shop, its uniform and its chip. */
export const letterOf = (name: string): string => name.trim().charAt(0).toUpperCase();

/** What may be said about the time left: `time` only when the buffer stays free. */
export type LeftKind = "time" | "none" | "over";

export function leftKind(m: Meter): LeftKind {
  if (m.remainingMinutes < 0) return "over";
  return m.bufferLeftMinutes > 0 ? "time" : "none";
}

/** Whether a day takes more work with the safety buffer kept. Never true for a past day. */
export const hasTime = (day: CalendarDay): boolean =>
  day.left !== null && leftKind(day.left.binding) === "time";

export type NoTime = {
  from: DateString;
  to: DateString;
  /** The first day after it with time again. Null: nobody has looked further, so the end is not known. */
  again: HoursLeft | null;
};

/** The first run of days without time left, today included. Null when every day has some. */
export function firstNoTime(days: CalendarDay[]): NoTime | null {
  const coming = days.filter((d) => d.left !== null);
  const start = coming.findIndex((d) => !hasTime(d));
  if (start < 0) return null;
  const length = coming.slice(start).findIndex(hasTime);
  const end = length < 0 ? coming.length : start + length;
  return {
    from: coming[start]!.date,
    to: coming[end - 1]!.date,
    again: coming[end]?.left ?? null,
  };
}

/** Every run of coming days without time left, the first one first. */
export function noTimeRuns(days: CalendarDay[]): NoTime[] {
  const run = firstNoTime(days);
  if (!run) return [];
  return [run, ...noTimeRuns(days.filter((d) => d.date > run.to))];
}

/** The first day after `today` with time left. */
export const nextWithTime = (days: CalendarDay[], today: DateString): HoursLeft | null =>
  days.find((d) => d.date > today && hasTime(d))?.left ?? null;

/** The days that decide the time left on one day: 7 in a row, or the day itself in a vacation. */
export function decidingDays(left: HoursLeft): { from: DateString; to: DateString } {
  if (left.binding.rule === "vacation_daily_cap") {
    const day = left.binding.date ?? left.date;
    return { from: day, to: day };
  }
  return { from: left.windowStart, to: left.windowEnd };
}

/**
 * Where one stretch over a limit is put right. Both ends are named: a vacation
 * day over its limit and the 7 days from it can begin on the same day.
 */
export const fixPlace = (s: OverStretch): string => `/calendar?fix=${s.worstFrom}&to=${s.worstTo}`;

/** The first problem first, by the dates that are shown. */
export const byDate = (a: OverStretch, b: OverStretch): number =>
  a.worstFrom.localeCompare(b.worstFrom) || a.worstTo.localeCompare(b.worstTo);

/** One of the two limits that Standard mode has for days near a vacation. */
export const isStandardLimit = (mode: LimitMode, { rule }: Pick<Meter, "rule">): boolean =>
  mode === "standard" && (rule === "standard_total_cap" || rule === "standard_class_day_cap");

/** Whether these days hold class days and vacation days. */
export function areMixed(
  { from, to }: { from: DateString; to: DateString },
  vacations: VacationPeriod[],
): boolean {
  const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i));
  const isFree = (d: DateString) => vacations.some((v) => v.startDate <= d && d <= v.endDate);
  return days.some(isFree) && !days.every(isFree);
}

export const isWorked = (shift: Shift, now: Date): boolean =>
  new Date(shift.endAt).getTime() <= now.getTime();

/** A shift that began already cannot be given up any more. */
export const hasStarted = (shift: Shift, now: Date): boolean =>
  new Date(shift.startAt).getTime() <= now.getTime();

/** Coming shifts, the next one first. One that is running now counts as coming. */
export const comingShifts = (shifts: Shift[], now: Date): Shift[] =>
  shifts.filter((s) => !isWorked(s, now)).sort((a, b) => a.startAt.localeCompare(b.startAt));

/** The plots of the town map (lib/pixel/map.ts) for days from the calendar API. */
export function townDays(
  days: CalendarDay[],
  shifts: Shift[],
  jobs: Pick<Job, "id" | "name" | "color">[],
  today: DateString,
  now: Date,
): TownDay[] {
  const jobOf = new Map(jobs.map((j) => [j.id, j]));
  return days.map((d) => ({
    date: d.date,
    past: d.date < today,
    today: d.date === today,
    room: hasTime(d),
    vacation: d.kind === "vacation",
    shops: shifts
      .filter((s) => s.date === d.date)
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .map((s) => {
        const job = jobOf.get(s.jobId);
        return {
          id: s.id,
          color: job?.color ?? "",
          letter: letterOf(job?.name ?? ""),
          done: isWorked(s, now),
        };
      }),
  }));
}

/** A range the calendar API accepts: at most 62 days. */
export const daysAhead = (
  from: DateString,
  count: number,
): { from: DateString; to: DateString } => ({
  from,
  to: addDays(from, Math.min(count, 62) - 1),
});
