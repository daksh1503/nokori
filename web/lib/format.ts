"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";

import type { DateString, Meter, Rule } from "./api";
import { formatDate, parseDate } from "./dates";
import { splitMinutes } from "./duration";

export type DateStyle =
  "short" | "long" | "weekday" | "dayMonth" | "monthYear" | "month" | "weekdayShort";

const dateOpts: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { day: "numeric", month: "short" },
  dayMonth: { day: "numeric", month: "short" },
  weekday: { weekday: "short", day: "numeric", month: "short" },
  long: { weekday: "long", day: "numeric", month: "long" },
  month: { month: "long" },
  monthYear: { month: "long", year: "numeric" },
  weekdayShort: { weekday: "short" },
};

const NBSP = "\u00a0";
/** A date or an amount never breaks over two lines. */
const keepTogether = (s: string) => s.replace(/ /g, NBSP);

/** English dates put the day first ("4–10 Jan"), like the signs in the town. */
function dateLocale(locale: string): string {
  return locale === "en" ? "en-GB" : locale;
}

/** "4–10 Jan", "30 Dec–5 Jan": both ends, never with years. */
export function formatDateRange(locale: string, from: DateString, to: DateString): string {
  const f = new Intl.DateTimeFormat(dateLocale(locale), { ...dateOpts.short, timeZone: "UTC" });
  const parts = f.formatRangeToParts(parseDate(from), parseDate(to));
  // Intl adds the years when they differ; each goes with the separator of its own half.
  const drop = new Set<number>();
  parts.forEach((p, i) => {
    if (p.type !== "year") return;
    drop.add(i);
    if (parts[i - 1]?.type === "literal" && parts[i - 1]?.source === p.source) drop.add(i - 1);
    else if (parts[i + 1]?.type === "literal" && parts[i + 1]?.source === p.source) drop.add(i + 1);
  });
  const text = parts
    .filter((_, i) => !drop.has(i))
    .map((p) => p.value)
    .join("")
    .trim();
  return keepTogether(text.replace(/\s*–\s*/, "–"));
}

/** Formatting helpers bound to the current locale and messages. */
export function useFormat() {
  const locale = useLocale();
  const tDur = useTranslations("Duration");
  const tRules = useTranslations("Rules");

  return useMemo(() => {
    /** "3h 30m", "2h", "45m"; the sign is dropped (callers say "left"/"over"). */
    const duration = (minutes: number) => {
      const { h, m } = splitMinutes(minutes);
      if (h && m) return keepTogether(tDur("hm", { h, m }));
      if (h || !m) return tDur("h", { h });
      return tDur("m", { m });
    };
    /** The time left on one day: a day has 24 hours, so more than that is "24h+". */
    const dayDuration = (minutes: number) =>
      minutes >= 1440 ? tDur("dayOrMore") : duration(minutes);
    /** The same amount in Japanese: "3時間30分". */
    const durationJa = (minutes: number) => {
      const { h, m } = splitMinutes(minutes);
      if (h && m) return tDur("hmJa", { h, m });
      return h ? tDur("hJa", { h }) : tDur("mJa", { m });
    };
    const date = (d: DateString, style: DateStyle = "short") =>
      keepTogether(formatDate(dateLocale(locale), d, dateOpts[style]).replace(",", ""));
    const range = (from: DateString, to: DateString) =>
      from === to ? date(from, "weekday") : formatDateRange(locale, from, to);
    const rule = (r: Rule, capMinutes: number) => tRules(r, { cap: duration(capMinutes) });
    const meterRule = (m: Pick<Meter, "rule" | "capMinutes">) => rule(m.rule, m.capMinutes);
    const yen = (n: number) => new Intl.NumberFormat(locale).format(n);
    return {
      duration,
      dayDuration,
      durationJa,
      date,
      range,
      /** @deprecated the same as `range` */
      rangeShort: range,
      rule,
      meterRule,
      yen,
      locale,
    };
  }, [locale, tDur, tRules]);
}
