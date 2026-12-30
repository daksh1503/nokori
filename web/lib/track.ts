import type { CSSProperties } from "react";

import type { DateString, Shift, TimeString } from "@/lib/api";
import { addDays } from "@/lib/dates";

/*
 * Where shifts sit on a day drawn from midnight to midnight (SPEC §9.1).
 * This places things on screen; it never adds up hours. Totals, statuses and
 * limits come from the API (the rules engine).
 */

export const DAY = 1440;

/** "17:30" → 1050. */
export function minuteOf(t: TimeString): number {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
}

export type Segment = {
  shift: Shift;
  /** Minutes from this day's midnight, 0–1440. */
  from: number;
  to: number;
  /** The shift began the day before. */
  continued: boolean;
  /** The shift carries on into the next day. */
  continues: boolean;
};

/**
 * The pieces of `shifts` that fall on `date`, in time order: a night shift
 * gives one piece on its own day and one, from midnight, on the next.
 */
export function segmentsOn(shifts: readonly Shift[], date: DateString): Segment[] {
  const yesterday = addDays(date, -1);
  const out: Segment[] = [];
  for (const shift of shifts) {
    const start = minuteOf(shift.start);
    const end = minuteOf(shift.end);
    if (shift.date === date) {
      const to = shift.endsNextDay ? DAY : end;
      if (to > start)
        out.push({
          shift,
          from: start,
          to,
          continued: false,
          continues: shift.endsNextDay && end > 0,
        });
    } else if (shift.date === yesterday && shift.endsNextDay && end > 0) {
      out.push({ shift, from: 0, to: end, continued: true, continues: false });
    }
  }
  return out.sort((a, b) => a.from - b.from);
}

/** A minute of the day as a percentage of the track. */
export const pct = (minute: number) => `${Math.round((minute / DAY) * 1e5) / 1e3}%`;

/**
 * A job's colour as light on the sky: the same hue, bright and vivid enough
 * to glow on any sky. In OKLCH, so every job ends up about equally bright.
 */
export function glow(color = "#8a93ad"): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(color.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const oa = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const ob = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  let hue = ((Math.atan2(ob, oa) * 180) / Math.PI + 360) % 360;
  // Slate and greys stay near white instead of turning blue.
  if (Math.hypot(oa, ob) < 0.06) return `oklch(0.9 0.02 ${round(hue)})`;
  // Dark orange and dark amber are neighbours, and close to the red that means
  // "over the limit". As light, orange is peach and amber is yellow.
  if (hue > 42 && hue < 78) hue = 90 + (hue - 42) / 6;
  else if (hue > 28 && hue <= 42) hue += 18;
  return `oklch(0.82 0.15 ${round(hue)})`;
}

/** A job's colour, plain and as light, for .shift-block and .shift-chip (globals.css). */
export const jobVars = (color = "#8a93ad") =>
  ({ "--job": color, "--job-light": glow(color) }) as CSSProperties;

const round = (n: number) => Math.round(n * 10) / 10;
