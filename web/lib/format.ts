"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";

import type { DateString, Meter, Rule } from "./api";
import { formatDate, parseDate } from "./dates";
import { splitMinutes } from "./duration";

export type DateStyle =
  "short" | "long" | "weekday" | "dayMonth" | "monthYear" | "weekdayShort" | "weekdayNarrow";

const dateOpts: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { month: "short", day: "numeric" },
  long: { weekday: "long", month: "long", day: "numeric" },
  weekday: { weekday: "short", month: "short", day: "numeric" },
  dayMonth: { day: "numeric", month: "short" },
  monthYear: { month: "long", year: "numeric" },
  weekdayShort: { weekday: "short" },
  weekdayNarrow: { weekday: "narrow" },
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
    /** The weekday in Japanese, one character: 月. */
    const kanji = (d: DateString) => formatDate("ja-JP", d, { weekday: "short" });
    /** "Dec 15 – 21" (Intl collapses the shared month). */
    const range = (from: DateString, to: DateString) => {
      const f = new Intl.DateTimeFormat(locale, { ...dateOpts.short, timeZone: "UTC" });
      return f.formatRange
        ? f.formatRange(parseDate(from), parseDate(to))
        : tCommon("dateRange", { from: date(from), to: date(to) });
    };
    /**
     * Like `range` but never with years: "Dec 26 – Jan 1", for tight labels.
     * Each year goes with the separator of its own half of the range.
     */
    const rangeShort = (from: DateString, to: DateString) => {
      const f = new Intl.DateTimeFormat(locale, { ...dateOpts.short, timeZone: "UTC" });
      if (!f.formatRangeToParts) return range(from, to);
      const parts = f.formatRangeToParts(parseDate(from), parseDate(to));
      const drop = new Set<number>();
      parts.forEach((p, i) => {
        if (p.type !== "year") return;
        drop.add(i);
        const before = parts[i - 1];
        const after = parts[i + 1];
        if (before?.type === "literal" && before.source === p.source) drop.add(i - 1);
        else if (after?.type === "literal" && after.source === p.source) drop.add(i + 1);
      });
      return parts
        .filter((_, i) => !drop.has(i))
        .map((p) => p.value)
        .join("")
        .trim();
    };
    const rule = (r: Rule, capMinutes: number) => tRules(r, { cap: duration(capMinutes) });
    const meterRule = (m: Pick<Meter, "rule" | "capMinutes">) => rule(m.rule, m.capMinutes);
    /** "a, b and c" in the locale's own way. */
    const list = (items: string[]) => new Intl.ListFormat(locale).format(items);
    const yen = (n: number) => new Intl.NumberFormat(locale).format(n);
    return { duration, date, kanji, range, rangeShort, rule, meterRule, list, yen, locale };
  }, [locale, tDur, tRules, tCommon]);
}
