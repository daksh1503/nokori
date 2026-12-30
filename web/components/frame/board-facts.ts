import type { DateString, OverStretch, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";

/* Which shifts lie on days over the limit. Dates only: no hours are worked out here. */

/** The last day a shift has hours on; one that ends at midnight has none on the next day. */
export const lastDayOf = (shift: Shift): DateString =>
  shift.endsNextDay && shift.end !== "00:00" ? addDays(shift.date, 1) : shift.date;

export const isOver = (shift: Shift, over: OverStretch[]): boolean =>
  over.some((s) => shift.date <= s.to && lastDayOf(shift) >= s.from);
