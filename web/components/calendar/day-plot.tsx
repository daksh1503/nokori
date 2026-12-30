"use client";

import { useTranslations } from "next-intl";

import { Sign } from "@/components/ui/panel";
import type { CalendarDay, Job, Shift } from "@/lib/api";
import { letterOf, hasTime } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import type { Road } from "@/lib/pixel/road";
import { useWords } from "@/lib/words";

import { lateShiftsInto, shiftsOf } from "./days";
import { LetterChip } from "./job-letter";
import { type LabelSizes, shortTime, textWidth, timeLines } from "./labels";

/** The letter of a job before a time, with its gap. */
const LETTER_WIDTH = 16;
const BETWEEN_LABELS = 3;

/** A night shift that ends on a day: a dark label with the letter of its own job. */
type NightEnd = { color: string; letter: string };
export type TimeLabel = {
  id: string;
  name: string | null;
  lines: string[];
  nightEnd: NightEnd | null;
};

type DayFacts = {
  date: string;
  shifts: Shift[];
  jobs: Map<string, Job>;
  sizes: LabelSizes;
};

/** The times of a day: its own under its shops, then the end of a shift from the night before. */
export function useTimeLabels() {
  const t = useTranslations("Calendar");
  return ({ date, shifts, jobs, sizes }: DayFacts): TimeLabel[] => {
    const { names, room, times } = sizes;
    const name = (s: Shift) => (names ? (jobs.get(s.jobId)?.name ?? "") : null);
    const late = lateShiftsInto(shifts, date).map((s) => {
      const short = t("until", { end: shortTime(s.end) });
      const fits = textWidth(short, times.font) + LETTER_WIDTH <= room;
      const { color = "", name: jobName = "" } = jobs.get(s.jobId) ?? {};
      return {
        id: s.id,
        name: name(s),
        lines: names ? [t("untilLong", { end: s.end })] : fits ? [short] : short.split(" "),
        nightEnd: { color, letter: letterOf(jobName) },
      };
    });
    const own = shiftsOf(shifts, date).map((s) => ({
      id: s.id,
      name: name(s),
      lines: names
        ? [t("range", { start: s.start, end: s.end })]
        : timeLines(s.start, s.end, room, times.font),
      nightEnd: null,
    }));
    return [...own, ...late];
  };
}

/** Height of a day's labels beyond the one line every row has room for, in CSS pixels. */
export function extraHeight(labels: TimeLabel[], { times }: LabelSizes): number {
  if (!labels.length) return 0;
  const lines = labels.reduce((n, l) => n + l.lines.length + (l.name ? 1 : 0), 0);
  return (lines - 1) * times.line + (labels.length - 1) * BETWEEN_LABELS;
}

/** One day on the map: a real button over its plot, with everything it says in its name. */
export function DayPlot({
  day,
  labels,
  shifts,
  jobs,
  road,
  sizes,
  row,
  column,
  permit,
  over,
  today,
  selected,
  focusable,
  onSelect,
}: {
  day: CalendarDay;
  labels: TimeLabel[];
  shifts: Shift[];
  jobs: Map<string, Job>;
  road: Road;
  sizes: LabelSizes;
  row: number;
  column: number;
  permit: boolean;
  /** The day lies in a stretch over a limit. */
  over: boolean;
  today: string;
  selected: boolean;
  focusable: boolean;
  onSelect: (date: string) => void;
}) {
  // narrow plots have no room for the month: there it stands on the road only
  const withMonth = day.date.endsWith("-01") && road.cell > 33;
  const name = useDayName({ day, shifts, jobs, permit, over, today, withMonth });
  const { date } = day;
  const height = road.rowHeight(row);
  const plotLeft = road.plots[column]!.x - road.cell / 2;
  // A plot narrower than a finger's 44 px borrows from the edges of the map.
  const hitWidth = `max(${dots(road.cell)}, 44px)`;
  const hitLeft = `calc(${dots(road.width / 2)} + ${column - 3.5} * ${hitWidth})`;
  const hasShop = shiftsOf(shifts, date).length > 0;
  return (
    <div role="gridcell" aria-selected={selected} className="contents">
      <button
        type="button"
        data-date={date}
        aria-label={name}
        aria-current={date === today ? "date" : undefined}
        tabIndex={focusable ? 0 : -1}
        onClick={() => onSelect(date)}
        className="group absolute cursor-pointer touch-manipulation focus-visible:z-10"
        style={{ left: hitLeft, width: hitWidth, top: 0, height: dots(height - 2) }}
      >
        <span
          className="absolute inset-y-0"
          style={{ left: `calc(${dots(plotLeft)} - ${hitLeft})`, width: dots(road.cell) }}
        >
          <span className="absolute top-0 left-1/2 -translate-x-1/2">
            <DayPlate date={date} today={today} withMonth={withMonth} lines={sizes.plate.lines} />
          </span>
          {!hasShop && day.left ? (
            <DaySign
              day={day}
              permit={permit}
              font={sizes.sign.font}
              bottom={dots(height - 2 - road.floor + 4)}
            />
          ) : null}
          <DayTimes
            labels={labels}
            font={sizes.times.font}
            past={date < today}
            top={dots(road.floor)}
          />
        </span>
      </button>
    </div>
  );
}

/** The enamel plate of a day: yellow today, grey when it is over. */
export function DayPlate({
  date,
  today,
  withMonth = false,
  lines = 1,
}: {
  date: string;
  today: string;
  withMonth?: boolean;
  /** Two: the weekday over the number, for large text on narrow plots. */
  lines?: 1 | 2;
}) {
  const plate = usePlateText();
  const look =
    date === today
      ? "bg-picked text-picked-ink"
      : date < today
        ? "bg-soft text-paper"
        : "bg-action text-action-ink";
  return (
    <span
      data-today={date === today ? "" : undefined}
      className={`day-plate block border-2 border-line text-center text-label leading-[1.08] font-bold group-hover:brightness-110 max-[369px]:px-0 max-[369px]:tracking-tight ${
        lines === 1 ? "px-1 whitespace-nowrap" : "w-min"
      } ${look}`}
    >
      {plate(date, withMonth)}
    </span>
  );
}

/** "Tue 29", or "Fri 1 Jan" where a month begins. */
function usePlateText() {
  const f = useFormat();
  return (date: string, withMonth = false) =>
    withMonth
      ? f.date(date, "weekday")
      : `${f.date(date, "weekdayShort")} ${Number(date.slice(8))}`;
}

/** How the name of a day begins: with what is seen, its plate and the sign before it. */
export function useDayWords() {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const words = useWords();
  const plate = usePlateText();
  return (day: CalendarDay | undefined, date: string, permit: boolean, withMonth = false) => [
    plate(date, withMonth),
    day?.left
      ? t("nameLeft", { time: permit ? words.timeLeft(day.left.binding) : f.duration(0) })
      : "",
    withMonth ? "" : f.date(date, "month"),
  ];
}

const dots = (n: number) => `calc(var(--u) * ${n})`;

type SignOf = { day: CalendarDay; permit: boolean; font: number };

function DaySign({ bottom, ...sign }: SignOf & { bottom: string }) {
  return (
    <span className="absolute left-1/2 -translate-x-1/2" style={{ bottom }}>
      <TimeSign {...sign} />
    </span>
  );
}

/** The time left on a coming day, on a small wooden sign; with snow on it when there is none. */
export function TimeSign({ day, permit, font }: SignOf) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const words = useWords();
  const time = permit && hasTime(day);
  // "3h 30m" stands on two lines on a narrow sign
  const amount = (time ? words.timeLeft(day.left!.binding) : f.duration(0)).split("\u00a0");
  return (
    <Sign
      tone={time ? "wood" : "snow"}
      className="flex-col !gap-0 !px-px leading-[1.08] whitespace-nowrap md:!px-1"
      style={{ fontSize: font }}
    >
      <span className="md:flex md:gap-1">
        {amount.map((part) => (
          <span key={part} className="block">
            {part}
          </span>
        ))}
      </span>
      <span className="block">{t("signLeft")}</span>
    </Sign>
  );
}

function DayTimes({
  labels,
  font,
  past,
  top,
}: {
  labels: TimeLabel[];
  font: number;
  past: boolean;
  top: string;
}) {
  if (!labels.length) return null;
  return (
    <span
      className="absolute left-1/2 flex w-full -translate-x-1/2 flex-col items-center"
      style={{ top: `calc(${top} + 2px)`, gap: BETWEEN_LABELS, fontSize: font }}
    >
      {labels.map((l) => (
        <span
          key={l.id}
          className={`block max-w-full border border-line px-0.5 text-center leading-[1.08] font-bold max-[369px]:px-0 md:px-1.5 ${
            l.nightEnd ? "bg-ink text-paper" : past ? "bg-paper text-soft" : "bg-paper text-ink"
          }`}
        >
          {l.name ? <span className="block truncate">{l.name}</span> : null}
          {l.lines.map((line, i) => (
            <span key={line} className="flex items-center justify-center gap-0.5 whitespace-nowrap">
              {l.nightEnd && i === 0 ? <LetterChip {...l.nightEnd} /> : null}
              {line}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

/** "Sat 9, 0h left, January, 2 shifts, 9h, over the limit. Konbini 09:00 to 13:00, …" */
function useDayName({
  day,
  shifts,
  jobs,
  permit,
  over,
  today,
  withMonth,
}: {
  day: CalendarDay;
  shifts: Shift[];
  jobs: Map<string, Job>;
  permit: boolean;
  over: boolean;
  today: string;
  withMonth: boolean;
}): string {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const dayWords = useDayWords();
  const own = shiftsOf(shifts, day.date);
  const late = lateShiftsInto(shifts, day.date);
  const job = (s: Shift) => jobs.get(s.jobId)?.name ?? "";
  const facts = [
    ...dayWords(day, day.date, permit, withMonth),
    day.date === today ? t("nameToday") : "",
    own.length || !late.length ? t("nameShifts", { count: own.length }) : "",
    day.minutes ? f.duration(day.minutes) : "",
    day.left && !permit ? tf("noPermit") : "",
    over ? t("nameOver") : "",
    day.kind === "vacation" ? t("nameVacation") : "",
  ];
  const times = [
    ...late.map((s) => t("nameLateShift", { job: job(s), end: s.end })),
    ...own.map((s) =>
      t(s.endsNextDay ? "nameShiftNextDay" : "nameShift", {
        job: job(s),
        start: s.start,
        end: s.end,
      }),
    ),
  ];
  return [facts, times]
    .map((part) => part.filter(Boolean).join(", "))
    .filter(Boolean)
    .join(". ");
}
