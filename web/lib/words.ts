"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useMemo } from "react";

import type { HoursLeft, Meter, OverStretch } from "./api";
import { decidingDays, leftKind, type NoTime } from "./facts";
import { useFormat } from "./format";

/**
 * The sentences about hours and limits, the same on every screen
 * (docs/DESIGN.md section 9). Each amount comes with its limit and its dates.
 */
export function useWords() {
  const t = useTranslations("Facts");
  const f = useFormat();
  const { list } = useFormatter();
  return useMemo(() => {
    const isDaily = (m: Meter) => m.rule === "vacation_daily_cap";

    /** "13h 30m", "24h+" or "0h": the time left on a day with the buffer kept. */
    const timeLeft = (m: Meter) =>
      leftKind(m) === "time" ? f.dayDuration(m.bufferLeftMinutes) : f.duration(0);

    /** The big answer for today and the same in Japanese. */
    const today = (m: Meter): { en: string; ja: string } => {
      switch (leftKind(m)) {
        case "time":
          return {
            en: t("leftToday", { time: f.dayDuration(m.bufferLeftMinutes) }),
            ja:
              m.bufferLeftMinutes >= 1440
                ? t("leftTodayAllJa")
                : t("leftTodayJa", { time: f.durationJa(m.bufferLeftMinutes) }),
          };
        case "none":
          return { en: t("noTimeToday"), ja: t("noTimeTodayJa") };
        case "over":
          return {
            en: t("over", { time: f.duration(m.remainingMinutes) }),
            ja: t("overJa", { time: f.durationJa(m.remainingMinutes) }),
          };
      }
    };

    /** "27h of 28h used, 25–31 Dec." with the limit that decides the day. */
    const used = (left: HoursLeft) => {
      const m = left.binding;
      const amounts = { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) };
      const { from, to } = decidingDays(left);
      if (isDaily(m)) return t("usedDay", { ...amounts, date: f.date(from, "weekday") });
      if (m.rule === "standard_class_day_cap")
        return t("usedClassDays", { ...amounts, range: f.range(from, to) });
      return t("used", { ...amounts, range: f.range(from, to) });
    };

    /** What is left of the safety buffer, in a sentence. */
    const buffer = (m: Meter, bufferMinutes: number) => {
      if (m.remainingMinutes <= 0) return t("bufferGone");
      if (m.bufferLeftMinutes < 0) return t("bufferPart", { time: f.duration(m.remainingMinutes) });
      return t("bufferKept", { time: f.duration(bufferMinutes) });
    };

    /** "1h over the limit" for a stretch; names the vacation-day limit when that is the one. */
    const over = (s: OverStretch) =>
      isDaily(s.worst)
        ? t("overDay", {
            time: f.duration(s.worst.remainingMinutes),
            cap: f.duration(s.worst.capMinutes),
          })
        : t("over", { time: f.duration(s.worst.remainingMinutes) });
    /** The dates the amount in over() counts. */
    const overDates = (s: OverStretch) => f.range(s.worstFrom, s.worstTo);

    /** "Work again from Mon 11 Jan: up to 3h 30m." */
    const again = (left: HoursLeft | null) =>
      left
        ? t("again", { date: f.date(left.date, "weekday"), time: timeLeft(left.binding) })
        : t("noAgain");

    /** "No time left for new shifts: 28 Dec–10 Jan" */
    const noTime = (runs: NoTime[]) => {
      // Where the days we know end, the run may go on: never name that day as its end.
      const dates = runs.map((r) =>
        r.again ? f.range(r.from, r.to) : t("andLater", { date: f.range(r.from, r.from) }),
      );
      return t("noTimeRange", { range: list(dates, { type: "conjunction" }) });
    };

    /** What the law still allows today; always called risky. */
    const legal = (m: Meter) =>
      m.remainingMinutes > 0
        ? t("legal", { time: f.dayDuration(m.remainingMinutes) })
        : t("legalNone");

    return { timeLeft, today, used, buffer, over, overDates, again, noTime, legal };
  }, [t, f, list]);
}
