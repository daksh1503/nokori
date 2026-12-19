import type { DateString, OutlookDay, Shift, TimeString } from "@/lib/api";
import { daysBetween } from "@/lib/dates";
import { stationMeter } from "@/lib/line";

/*
 * Drawing helpers for Home (SPEC §9.2): the week dial and the signal box.
 * These place things on screen; they never add up hours. Totals, statuses
 * and limits come from the API (the rules engine).
 */

/** Hours shown around the dial: 7 days, today at the top. */
export const WEEK_HOURS = 168;

/** "17:30" → 17.5. */
export function hourOf(t: TimeString): number {
  const [h = "0", m = "0"] = t.split(":");
  return Number(h) + Number(m) / 60;
}

export type Span = { id: string; jobId: string; start: number; end: number };

/**
 * Where each shift sits on the dial, in hours from midnight at the start of
 * `from`: a shift on the next day at 17:00 starts at 41. A shift past
 * midnight ends after 24 on its own day. Pieces outside the 7 days are cut
 * off, and shifts entirely outside are dropped.
 */
export function shiftSpans(shifts: Shift[], from: DateString): Span[] {
  const out: Span[] = [];
  for (const s of shifts) {
    const base = daysBetween(from, s.date) * 24;
    const start = base + hourOf(s.start);
    const end = base + hourOf(s.end) + (s.endsNextDay ? 24 : 0);
    const a = Math.max(0, start);
    const b = Math.min(WEEK_HOURS, end);
    if (b > a) out.push({ id: s.id, jobId: s.jobId, start: a, end: b });
  }
  return out.sort((x, y) => x.start - y.start);
}

/** Degrees for an hour on the dial: 0 at the top, clockwise. */
export function dialAngle(h: number): number {
  return -90 + (h / WEEK_HOURS) * 360;
}

/** The point at hour `h` on a circle of radius `r` around (cx, cy). */
export function polar(cx: number, cy: number, r: number, h: number): [number, number] {
  const a = (dialAngle(h) * Math.PI) / 180;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return [round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))];
}

/** An SVG arc from hour `h1` to `h2`, clockwise. */
export function arcPath(cx: number, cy: number, r: number, h1: number, h2: number): string {
  const [x1, y1] = polar(cx, cy, r, h1);
  const [x2, y2] = polar(cx, cy, r, h2);
  const large = h2 - h1 > WEEK_HOURS / 2 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

/** Length of that arc, for drawing it in with a dash. */
export function arcLength(r: number, h1: number, h2: number): number {
  return (2 * Math.PI * r * (h2 - h1)) / WEEK_HOURS;
}

/**
 * Where the train on the signal box stops: before the first week whose
 * signal is red (over the limit), or null when every signal lets it through.
 */
export function trainStop(stations: OutlookDay[]): number | null {
  const i = stations.findIndex((d) => stationMeter(d).status === "over");
  return i < 0 ? null : i;
}
