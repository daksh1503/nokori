"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { TownText } from "@/components/town/town-text";
import type { DateString, LimitSettings, OverStretch, VacationPeriod } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { roadArrows, walkerHome } from "@/lib/pixel/map";
import type { Road } from "@/lib/pixel/road";
import { useWords } from "@/lib/words";

import type { Days } from "./days";
import {
  LABEL_FONT,
  type LabelKind,
  placeLabels,
  type Taken,
  textWidth,
  type WantedLabel,
} from "./labels";

const LOOKS: Record<LabelKind, string> = {
  over: "border-2 border-line bg-paper px-1.5 text-label leading-[1.15] font-bold text-status-over",
  vacation:
    "border-2 border-line bg-picked px-1.5 text-label leading-[1.15] font-bold text-picked-ink",
  limits: "border-2 border-line bg-paper px-1.5 text-label leading-[1.15] font-bold text-ink",
  month: "",
};
const PADDING = 18;
/** Width of an arrow on the road and half the width of the small student, in dots. */
const ARROW = 5;
const HALF_WALKER = 5;
/** A word may end nearer to an arrow than to another word, in CSS pixels. */
const NEAR_ARROW = 5;

/** The road the small student stands on. */
function walkerOn(road: Road, unit: number, date: DateString): Taken[] {
  const plot = road.plot(date);
  if (!plot) return [];
  const { x, r } = road.at(walkerHome(road, plot));
  return [{ row: r, left: (x - HALF_WALKER) * unit, right: (x + HALF_WALKER) * unit }];
}

/**
 * Words on the road: each stretch over a limit with its dates, the months, the
 * vacations with their limits. The same facts are in the names of the days and
 * in the text box, so screen readers skip these.
 */
export function RoadWords({
  shown,
  road,
  unit,
  over,
  vacations,
  limits,
  walkerDate,
  textScale,
}: {
  shown: Days;
  road: Road;
  unit: number;
  over: OverStretch[];
  vacations: VacationPeriod[];
  limits: LimitSettings;
  /** The day the small student stands on. */
  walkerDate: DateString;
  /** How much larger the text is than usual. */
  textScale: number;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const words = useWords();
  const labels = useMemo(() => {
    const reading = (text: string) => textWidth(text, LABEL_FONT * textScale) + PADDING * textScale;
    const stretches = over.map((s): WantedLabel => {
      const text = t("onRoad", { what: words.over(s), range: words.overDates(s) });
      const short = t("overShort", { time: f.duration(s.worst.remainingMinutes) });
      const { from, to } = s;
      return {
        key: `over${s.worst.rule}${from}`,
        kind: "over",
        text,
        width: reading(text),
        from,
        to,
        short: { text: short, width: reading(short) },
      };
    });
    const months = monthsIn(shown).map(({ from, to }): WantedLabel => {
      const text = f.date(from, "month");
      return {
        key: from,
        kind: "month",
        text,
        width: (text.length * 5 + 2) * unit * textScale,
        from,
        to,
      };
    });
    const names = vacations.map((v): WantedLabel => {
      const text = v.label || t("vacation");
      const width = Math.min(200 * textScale, reading(text));
      return { key: v.id, kind: "vacation", text, width, from: v.startDate, to: v.endDate };
    });
    const caps = vacations.map((v): WantedLabel => {
      const text = t("vacationLimits", {
        window: f.duration(limits.vacationWindowCapMinutes),
        day: f.duration(limits.vacationDailyCapMinutes),
      });
      const days = { from: v.startDate, to: v.endDate };
      return {
        key: `${v.id}limits`,
        kind: "limits",
        text,
        width: reading(text),
        ...days,
        wholeWeeks: true,
      };
    });
    return placeLabels(road, unit, [...stretches, ...months, ...names, ...caps], over, {
      student: walkerOn(road, unit, walkerDate),
      arrows: roadArrows(road).map(({ r, x }) => ({
        row: r,
        left: x * unit + NEAR_ARROW,
        right: (x + ARROW) * unit,
      })),
    });
  }, [road, unit, shown, over, vacations, limits, walkerDate, textScale, t, f, words]);
  return (
    <div aria-hidden="true" className="pointer-events-none">
      {labels.map((l) => (
        <span
          key={l.key}
          className="absolute flex -translate-y-1/2 items-center"
          style={{
            left: l.left,
            maxWidth: l.width,
            top: `calc(var(--u) * ${road.roadY(l.row) + 0.5})`,
          }}
        >
          {l.kind === "month" ? (
            <TownText className="whitespace-nowrap rim">{l.text}</TownText>
          ) : (
            <span
              className={`${LOOKS[l.kind]} ${l.kind === "vacation" ? "truncate" : "whitespace-nowrap"}`}
            >
              {l.text}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

/** The months on the map, each with its days there. */
function monthsIn({ from, to }: Days): Days[] {
  const months: Days[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const last = months[months.length - 1];
    if (last && last.from.slice(0, 7) === day.slice(0, 7)) last.to = day;
    else months.push({ from: day, to: day });
  }
  return months;
}
