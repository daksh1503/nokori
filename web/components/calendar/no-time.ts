"use client";

import { useFormatter, useTranslations } from "next-intl";

import type { CalendarDay, DateString } from "@/lib/api";
import { noTimeRuns, type NoTime } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { useWords } from "@/lib/words";

import { touches, type Days } from "./days";

/** A run that begins on the first day we know, later than today, may have begun before it. */
export const hasOpenStart = (run: NoTime, days: CalendarDay[], today: DateString): boolean =>
  run.from === days[0]?.date && run.from > today;

/**
 * "No time left for new shifts: 28 Dec–10 Jan", for the runs that touch `shown`. Where
 * the days we know begin or end, that day is not named as the start or the end of a run.
 */
export function useNoTimeWords() {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const words = useWords();
  const { list } = useFormatter();
  return (days: CalendarDay[], today: DateString, shown?: Days): string | null => {
    const runs = noTimeRuns(days).filter((run) => !shown || touches(run, shown));
    if (!runs.length) return null;
    if (!runs.some((run) => hasOpenStart(run, days, today))) return words.noTime(runs);
    const dates = runs.map((run) => {
      if (hasOpenStart(run, days, today))
        return t(run.again ? "noTimeUntil" : "noTimeUntilLater", { date: f.date(run.to) });
      return run.again
        ? f.range(run.from, run.to)
        : tf("andLater", { date: f.date(run.from, "weekday") });
    });
    return tf("noTimeRange", { range: list(dates, { type: "conjunction" }) });
  };
}
