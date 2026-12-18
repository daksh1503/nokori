import type { OutlookDay } from "@/lib/api";

/**
 * Drawing geometry for the 4-week outlook. Totals, caps and statuses come
 * from the API (the rules engine); these helpers only place them on a chart.
 */

/** The top of the chart: a little above the highest cap or total. */
export function chartMax(days: OutlookDay[]): number {
  const top = Math.max(1, ...days.map((d) => Math.max(d.window.capMinutes, d.window.usedMinutes)));
  return top * 1.1;
}

/**
 * Splits one bar into the part under the buffer, the part inside the buffer
 * and the part over the cap, in minutes. The parts add back up to the bar.
 */
export function barParts(usedMinutes: number, capMinutes: number, bufferMinutes: number) {
  const used = Math.max(0, usedMinutes);
  const bufferStart = Math.max(0, capMinutes - bufferMinutes);
  const under = Math.min(used, bufferStart);
  const inBuffer = Math.min(Math.max(0, used - bufferStart), capMinutes - bufferStart);
  const over = Math.max(0, used - capMinutes);
  return { under, inBuffer, over };
}

/** The day with the least room left (the earliest on a tie): the one worth explaining first. */
export function tightestIndex(days: OutlookDay[]): number {
  let best = 0;
  days.forEach((d, i) => {
    if (d.window.remainingMinutes < days[best]!.window.remainingMinutes) best = i;
  });
  return best;
}
