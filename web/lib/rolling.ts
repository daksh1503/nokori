import type { DateString, DayStatus, Meter, OutlookDay, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { stationMeter, stations } from "@/lib/line";
import { segmentsOn } from "@/lib/track";

/*
 * Layout of Home's rolling window (SPEC §9.2). It places days and picks
 * which window to show; every total, limit and status in it comes from the
 * API's outlook (the rules engine).
 */

/** Days before today that the first windows reach back into. */
export const PAST = 6;
/** Days one window covers. */
export const SPAN = 7;

/** The day of a column: column 6 is the first outlook day (today). */
export function columnDate(outlook: readonly OutlookDay[], column: number): DateString {
  return addDays(outlook[0]!.date, column - PAST);
}

/**
 * The window the lens starts on: the first of the 4 weeks that is over the
 * limit, else the first inside the buffer, else the one with least room.
 */
export function startIndex(outlook: OutlookDay[]): number {
  const weeks = stations(outlook);
  const pick =
    weeks.find((d) => stationMeter(d).status === "over") ??
    weeks.find((d) => stationMeter(d).status === "caution") ??
    weeks.reduce((a, b) =>
      stationMeter(b).remainingMinutes < stationMeter(a).remainingMinutes ? b : a,
    );
  return outlook.indexOf(pick);
}

/** Keeps a window index inside the outlook. */
export const clampIndex = (i: number, length: number) => Math.min(length - 1, Math.max(0, i));

/** The limit sits this far up the chart; the rest is headroom for going over. */
export const LIMIT_AT = 0.62;
/** Going over jumps clear of the limit line: one minute over must be seen. */
const OVER_FROM = 0.76;

/**
 * Height on the chart, 0–1, of a window's hours against its own limit. A
 * picture, not a scale: over the limit is drawn apart from up to it, because
 * that is the one thing the chart is there to show.
 */
export function level(d: OutlookDay): number {
  const { usedMinutes, capMinutes } = d.window;
  if (capMinutes <= 0) return 0;
  const share = usedMinutes / capMinutes;
  if (share > 1) return Math.min(1, OVER_FROM + (share - 1) * 1.3);
  return Math.max(0, share * LIMIT_AT);
}

/** The first and last day of the week a card stands for: 7 outlook days. */
export const weekOf = (outlook: readonly OutlookDay[], week: number) => ({
  from: outlook[week * 7]!.date,
  to: outlook[Math.min(week * 7 + 6, outlook.length - 1)]!.date,
});

const noHours: Meter = {
  rule: "class_window_cap",
  capMinutes: 0,
  usedMinutes: 0,
  remainingMinutes: 0,
  bufferLeftMinutes: 0,
  status: "ok",
};

/** Days without figures, so Home has its real shape before they arrive. */
export function blankOutlook(today: DateString): OutlookDay[] {
  return Array.from({ length: 28 }, (_, i) => {
    const date = addDays(today, i);
    return {
      date,
      kind: "class",
      minutes: 0,
      windowStart: addDays(date, -PAST),
      window: noHours,
      binding: noHours,
    };
  });
}
export function blankDays(today: DateString): DayStatus[] {
  return blankOutlook(today)
    .slice(0, 7)
    .map(({ date, kind }) => ({ date, kind, minutes: 0, status: "ok" }));
}

/**
 * The first day a new shift at these minutes neither overlaps a saved one nor
 * has already begun, so the shift sheets don't open on a warning. Falls back
 * to today.
 */
export function firstFreeDay(
  shifts: readonly Shift[],
  today: DateString,
  now: number,
  { from, to }: { from: number; to: number },
): DateString {
  for (let i = now < from ? 0 : 1; i < 28; i++) {
    const date = addDays(today, i);
    if (segmentsOn(shifts, date).every((s) => s.to <= from || s.from >= to)) return date;
  }
  return today;
}

/** The shift under way, or else the next one to start. */
export function nextShift(shifts: readonly Shift[], now: number): Shift | undefined {
  return (
    shifts
      // A shift still being saved has no confirmed start yet.
      .filter((s) => !s.id.startsWith("pending-") && Date.parse(s.endAt) > now)
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0]
  );
}
