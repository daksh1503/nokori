"use client";

import { useTranslations } from "next-intl";

import { Sign } from "@/components/ui/panel";
import type { CalendarDay, Job, Shift } from "@/lib/api";
import { hasTime } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import type { Road } from "@/lib/pixel/road";
import { useWords } from "@/lib/words";

import { lateShiftsInto, shiftsOf } from "./days";
import { LetterChip, letterOf } from "./job-letter";
import { shortTime, textWidth, timeLines } from "./labels";

/** Plots at least this wide (CSS pixels) show the job's name and full times. */
const ROOM_FOR_NAMES = 92;
/** Padding and outline of a label, left and right together. */
const LABEL_EDGE = 6;
/** The letter of a job before a time, with its gap. */
const LETTER_WIDTH = 16;
const LINE_HEIGHT = 15;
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
  cellWidth: number;
};

/** The times of a day: its own under its shops, then the end of a shift from the night before. */
export function useTimeLabels() {
  const t = useTranslations("Calendar");
  return ({ date, shifts, jobs, cellWidth }: DayFacts): TimeLabel[] => {
    const names = cellWidth >= ROOM_FOR_NAMES;
    const name = (s: Shift) => (names ? (jobs.get(s.jobId)?.name ?? "") : null);
    const late = lateShiftsInto(shifts, date).map((s) => {
      const short = t("until", { end: shortTime(s.end) });
      const fits = textWidth(short, 12) + LETTER_WIDTH <= cellWidth - LABEL_EDGE;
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
        : timeLines(s.start, s.end, cellWidth - LABEL_EDGE),
      nightEnd: null,
    }));
    return [...own, ...late];
  };
}

/** Height of a day's labels beyond the one line every row has room for, in CSS pixels. */
export function extraHeight(labels: TimeLabel[]): number {
  if (!labels.length) return 0;
  const lines = labels.reduce((n, l) => n + l.lines.length + (l.name ? 1 : 0), 0);
  return (lines - 1) * LINE_HEIGHT + (labels.length - 1) * BETWEEN_LABELS;
}

/** One day on the map: a real button over its plot, with everything it says in its name. */
export function DayPlot({
  day,
  labels,
  shifts,
  jobs,
  road,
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
  const name = useDayName({ day, shifts, jobs, permit, over, today });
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
            {/* narrow plots have no room for the month: there it stands on the road only */}
            <DayPlate
              date={date}
              today={today}
              withMonth={date.endsWith("-01") && road.cell > 33}
            />
          </span>
          {!hasShop && day.left ? (
            <DaySign day={day} permit={permit} bottom={dots(height - 2 - road.floor + 4)} />
          ) : null}
          <DayTimes labels={labels} past={date < today} top={dots(road.floor)} />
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
}: {
  date: string;
  today: string;
  withMonth?: boolean;
}) {
  const f = useFormat();
  const look =
    date === today
      ? "bg-picked text-picked-ink"
      : date < today
        ? "bg-soft text-paper"
        : "bg-action text-action-ink";
  return (
    <span
      className={`block border-2 border-line px-1 text-label leading-[14px] font-bold whitespace-nowrap group-hover:brightness-110 max-[369px]:px-0 max-[369px]:text-[12px] ${look}`}
    >
      {f.date(date, "weekdayShort")} {withMonth ? f.date(date) : Number(date.slice(8))}
    </span>
  );
}

const dots = (n: number) => `calc(var(--u) * ${n})`;

function DaySign({ day, permit, bottom }: { day: CalendarDay; permit: boolean; bottom: string }) {
  return (
    <span className="absolute left-1/2 -translate-x-1/2" style={{ bottom }}>
      <TimeSign day={day} permit={permit} />
    </span>
  );
}

/** The time left on a coming day, on a small wooden sign; with snow on it when there is none. */
export function TimeSign({ day, permit }: { day: CalendarDay; permit: boolean }) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const words = useWords();
  const time = permit && hasTime(day);
  // "3h 30m" stands on two lines on a narrow sign
  const amount = (time ? words.timeLeft(day.left!.binding) : f.duration(0)).split("\u00a0");
  return (
    <Sign
      tone={time ? "wood" : "snow"}
      className="flex-col !gap-0 !px-px text-label leading-[14px] whitespace-nowrap max-[369px]:text-[12px] md:!px-1"
    >
      <span className="md:flex md:gap-1">
        {amount.map((part) => (
          <span key={part} className="block">
            {part}
          </span>
        ))}
      </span>
      <span className="hidden text-[12px] leading-[13px] md:block">{t("signLeft")}</span>
    </Sign>
  );
}

function DayTimes({ labels, past, top }: { labels: TimeLabel[]; past: boolean; top: string }) {
  if (!labels.length) return null;
  return (
    <span
      className="absolute left-1/2 flex w-full -translate-x-1/2 flex-col items-center"
      style={{ top: `calc(${top} + 2px)`, gap: BETWEEN_LABELS }}
    >
      {labels.map((l) => (
        <span
          key={l.id}
          className={`block max-w-full border border-line px-0.5 text-center text-[12px] leading-[14px] font-bold md:px-1.5 ${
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

/** "Sat 9 Jan, 2 shifts, 9h, 0h left, over the limit. Konbini 09:00 to 13:00, …" */
function useDayName({
  day,
  shifts,
  jobs,
  permit,
  over,
  today,
}: {
  day: CalendarDay;
  shifts: Shift[];
  jobs: Map<string, Job>;
  permit: boolean;
  over: boolean;
  today: string;
}): string {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const words = useWords();
  const own = shiftsOf(shifts, day.date);
  const late = lateShiftsInto(shifts, day.date);
  const job = (s: Shift) => jobs.get(s.jobId)?.name ?? "";
  const date = f.date(day.date, "weekday");
  const facts = [
    day.date === today ? t("nameToday", { date }) : date,
    own.length || !late.length ? t("nameShifts", { count: own.length }) : "",
    day.minutes ? f.duration(day.minutes) : "",
    day.left &&
      (permit ? t("nameLeft", { time: words.timeLeft(day.left.binding) }) : tf("noPermit")),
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
