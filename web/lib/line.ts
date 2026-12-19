import type { Meter, OutlookDay, Status } from "@/lib/api";

const severity: Record<Status, number> = { over: 2, caution: 1, ok: 0 };

/**
 * The meter a station shows: the binding one when it is not ok (it may be a
 * vacation day's 8h cap), otherwise the 7-day cap, so a quiet vacation week
 * reads "of 40h", not "of 8h".
 */
export function stationMeter(d: OutlookDay): Meter {
  return d.binding.status === "ok" ? d.window : d.binding;
}

/**
 * Picks the stations of the 4-week line: for each block of 7 outlook days,
 * the 7-day window (ending in that block) that is most severe, then has the
 * least room left, so a window over the limit or inside the buffer is never
 * hidden between stations. Totals and statuses come from the API (the rules
 * engine); this only selects.
 */
export function stations(days: OutlookDay[]): OutlookDay[] {
  const out: OutlookDay[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const block = days.slice(i, i + 7);
    let worst = block[0]!;
    for (const d of block) {
      const a = stationMeter(d);
      const b = stationMeter(worst);
      if (
        severity[a.status] > severity[b.status] ||
        (severity[a.status] === severity[b.status] && a.remainingMinutes < b.remainingMinutes)
      )
        worst = d;
    }
    out.push(worst);
  }
  return out;
}

/**
 * The whole hours shown inside a station dot. Rounded down, except when the
 * meter is over: then rounded up, so "28" never labels a window that is over 28h.
 */
export function dotHours(m: Meter): number {
  const h = m.usedMinutes / 60;
  return m.status === "over" ? Math.ceil(h) : Math.floor(h);
}

/** How full a station's bar is drawn, 0–100. */
export function fillPercent(m: Meter): number {
  if (m.capMinutes <= 0) return 0;
  return Math.min(100, Math.max(0, (m.usedMinutes / m.capMinutes) * 100));
}

/**
 * Where Home's 7-day window rests when it is not moving: the index k of the
 * first day of the most severe window that fits in `days` (the window ending
 * on day k + 6), then the one with the least room left, earliest on ties.
 * Statuses and totals come from the rules engine; this only selects.
 * Null when fewer than 7 days are given.
 */
export function tightestWindow(days: OutlookDay[]): number | null {
  if (days.length < 7) return null;
  let best = 0;
  for (let k = 1; k + 6 < days.length; k++) {
    const a = days[k + 6]!.window;
    const b = days[best + 6]!.window;
    if (
      severity[a.status] > severity[b.status] ||
      (severity[a.status] === severity[b.status] && a.remainingMinutes < b.remainingMinutes)
    )
      best = k;
  }
  return best;
}

/**
 * How tall a day's worked time is drawn, 0–100, against the busiest day
 * shown (`most`). Any work at all stays visible (at least 12%).
 */
export function dayFillPercent(minutes: number, most: number): number {
  if (minutes <= 0 || most <= 0) return 0;
  return Math.min(100, Math.max(12, (minutes / most) * 100));
}
