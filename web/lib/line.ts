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
