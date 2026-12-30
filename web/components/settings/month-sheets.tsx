"use client";

import { useCallback, type CSSProperties } from "react";

import { Sprite } from "@/components/town/sprite";
import { TownText } from "@/components/town/town-text";
import type { DateString } from "@/lib/api";
import { formatDate } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { MONTH_WIDTH, monthPic } from "@/lib/pixel/room";

import { monthPage, monthsOf, type Days } from "./month-page";

/** The name of the month on a sheet of the calendar. Drawn paper is light by day and by night. */
export function MonthName({
  month,
  className = "",
  style,
}: {
  month: DateString;
  className?: string;
  style?: CSSProperties;
}) {
  const { locale } = useFormat();
  return (
    <span
      aria-hidden="true"
      className={`flex justify-center overflow-hidden whitespace-nowrap text-key-ink ${className}`}
      style={style}
    >
      <TownText>{formatDate(locale, month, { month: "short" })}</TownText>
    </span>
  );
}

/** More sheets than this do not hang beside each other. */
const MOST_SHEETS = 3;

/**
 * The sheets of the wall calendar a vacation is marked on. A picture of the dates
 * that stand beside it in words; of a very long one the first months.
 */
export function MonthSheets({ days }: { days: Days }) {
  return (
    <span className="flex shrink-0 gap-1" aria-hidden="true">
      {monthsOf(days)
        .slice(0, MOST_SHEETS)
        .map((month) => (
          <MonthSheet key={month} month={month} startDate={days.startDate} endDate={days.endDate} />
        ))}
    </span>
  );
}

function MonthSheet({ month, startDate, endDate }: Days & { month: DateString }) {
  const pic = useCallback(
    () => monthPic(monthPage(month, [{ startDate, endDate }])),
    [month, startDate, endDate],
  );
  return (
    <span className="relative" style={{ width: `calc(var(--u) * ${MONTH_WIDTH})` }}>
      <Sprite pic={pic} lit />
      <MonthName
        month={month}
        className="absolute inset-x-0"
        style={{ top: "calc(var(--u) * 3)" }}
      />
    </span>
  );
}
