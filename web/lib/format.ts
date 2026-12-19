"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";

import type { DateString, Meter, Rule } from "./api";
import { formatDate, parseDate } from "./dates";
import { splitMinutes } from "./duration";

export type DateStyle = "short" | "long" | "weekday" | "dayMonth" | "monthYear" | "weekdayShort";

const dateOpts: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { month: "short", day: "numeric" },
  long: { weekday: "long", month: "long", day: "numeric" },
  weekday: { weekday: "short", month: "short", day: "numeric" },
  dayMonth: { day: "numeric", month: "short" },
  monthYear: { month: "long", year: "numeric" },
  weekdayShort: { weekday: "short" },
};

/** Formatting helpers bound to the current locale and messages. */
export function useFormat() {
  const locale = useLocale();
  const tDur = useTranslations("Duration");
  const tRules = useTranslations("Rules");
  const tCommon = useTranslations("Common");

  return useMemo(() => {
    /** "3h 30m", "2h", "45m"; the sign is dropped (callers say "left"/"over"). */
    const duration = (minutes: number) => {
      const { h, m } = splitMinutes(minutes);
      if (h && m) return tDur("hm", { h, m });
      if (h) return tDur("h", { h });
      return tDur("m", { m });
    };
    const date = (d: DateString, style: DateStyle = "short") =>
      formatDate(locale, d, dateOpts[style]);
    /** "Dec 15 – 21" (Intl collapses the shared month). */
    const range = (from: DateString, to: DateString) => {
      const f = new Intl.DateTimeFormat(locale, { ...dateOpts.short, timeZone: "UTC" });
      return f.formatRange
        ? f.formatRange(parseDate(from), parseDate(to))
        : tCommon("dateRange", { from: date(from), to: date(to) });
    };
    const rule = (r: Rule, capMinutes: number) => tRules(r, { cap: duration(capMinutes) });
    const meterRule = (m: Pick<Meter, "rule" | "capMinutes">) => rule(m.rule, m.capMinutes);
    const yen = (n: number) => new Intl.NumberFormat(locale).format(n);
    return { duration, date, range, rule, meterRule, yen, locale };
  }, [locale, tDur, tRules, tCommon]);
}
