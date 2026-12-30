import type { DateString } from "@/lib/api";
import { addDays, daysBetween, parseDate, startOfWeek, toDateString } from "@/lib/dates";
import type { MonthPage } from "@/lib/pixel/room";

/** First and last day of a vacation. */
export type Days = { startDate: DateString; endDate: DateString };

export const firstOfMonth = (day: DateString): DateString => `${day.slice(0, 7)}-01`;

/** The first day of the month after the one of this day. */
function nextMonth(day: DateString): DateString {
  const d = parseDate(firstOfMonth(day));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return toDateString(d);
}

/** The sheet of the month this day lies in, with the days of the vacations on it. */
export function monthPage(day: DateString, vacations: readonly Days[]): MonthPage {
  const first = firstOfMonth(day);
  const length = daysBetween(first, nextMonth(first));
  return {
    lead: daysBetween(startOfWeek(first), first),
    marked: Array.from({ length }, (_, n) => {
      const date = addDays(first, n);
      return vacations.some((v) => v.startDate <= date && date <= v.endDate);
    }),
  };
}

/** The first day of every month a vacation touches. */
export function monthsOf({ startDate, endDate }: Days): DateString[] {
  const months: DateString[] = [];
  for (let m = firstOfMonth(startDate); m <= endDate; m = nextMonth(m)) months.push(m);
  return months;
}

/** The month on the wall: the one of the next vacation, or of today while one runs or none comes. */
export function monthOnWall(today: DateString, vacations: readonly Days[]): DateString {
  const next = vacations
    .filter((v) => v.endDate >= today)
    .map((v) => v.startDate)
    .sort()[0];
  return firstOfMonth(next && next > today ? next : today);
}
