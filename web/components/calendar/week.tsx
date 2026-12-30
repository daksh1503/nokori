"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { DayHours, daySky, HourAxis } from "@/components/calendar/hours";
import {
  Bands,
  DayHoursText,
  DayLeft,
  FixOutline,
  jobOf,
  useDay,
  useFlick,
  useOverWords,
  VacationTag,
  type CalendarData,
} from "@/components/calendar/shared";
import { useSheets } from "@/components/sheets";
import { StatusPill } from "@/components/status-pill";
import { buttonClass } from "@/components/ui/button";
import { runs } from "@/lib/calendar";
import { useFormat } from "@/lib/format";
import { pct } from "@/lib/track";

function weekRuns(days: string[], data: CalendarData) {
  return {
    bands: runs(days, (d) => data.byDate?.get(d)?.status ?? null),
    outline: runs(days, (d) => (data.fixing(d) ? (true as const) : null)),
  };
}

/** Seven days side by side, midnight to midnight, over the colours of the sky. */
export function WeekGrid({ days, data }: { days: string[]; data: CalendarData }) {
  const { bands, outline } = weekRuns(days, data);
  const overWords = useOverWords(days, data.over);
  return (
    <div
      aria-busy={!data.byDate}
      className="flex h-(--frame) overflow-hidden rounded-[20px] bg-card shadow-card select-none [--top:7.375rem]"
    >
      <HourAxis
        minute={days.includes(data.today) ? data.minute : undefined}
        className="mt-(--top) mb-2 w-[3.25rem] shrink-0"
      />
      <div className="relative min-w-0 flex-1">
        <ol className="grid h-full grid-cols-7">
          {days.map((d) => (
            <WeekDay key={d} date={d} data={data} />
          ))}
        </ol>
        <Bands words overWords={overWords} runs={bands} className="top-[6.5rem] lg:top-[6rem]" />
        <FixOutline runs={outline} status={data.fixStatus} />
      </div>
    </div>
  );
}

function WeekDay({ date, data }: { date: string; data: CalendarData }) {
  const t = useTranslations("Calendar");
  const ts = useTranslations("Status");
  const f = useFormat();
  const sheets = useSheets();
  const { hours, long, status, left } = useDay(date, data);
  const today = date === data.today;
  return (
    <li className="flex min-w-0 flex-col border-l border-rule pb-2">
      <div className="h-(--top) shrink-0 px-1.5 pt-2 lg:px-2.5">
        <div className="flex items-center">
          <h3 className="flex min-w-0 flex-1 items-center gap-1 lg:gap-2">
            <span className="sr-only">{long}</span>
            <span
              aria-hidden="true"
              className={`grid h-8 place-items-center rounded-lg text-xl font-bold tabular-nums lg:h-9 lg:rounded-xl lg:text-2xl ${today ? "min-w-8 bg-pick px-1 text-pick-ink lg:min-w-9" : ""}`}
            >
              {Number(date.slice(8))}
            </span>
            <span aria-hidden="true" className="text-xs leading-tight">
              <span className="hidden font-semibold lg:block">{f.date(date, "weekdayShort")}</span>
              <span lang="ja" className="block text-muted">
                {f.kanji(date)}
              </span>
            </span>
          </h3>
          <button
            type="button"
            onClick={() => sheets.openShift({ date })}
            aria-label={t("addOnDate", { date: long })}
            className="-mr-1 grid size-11 shrink-0 place-items-center rounded-xl text-muted transition-colors duration-150 hover:bg-surface hover:text-foreground"
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-0.5 text-xs leading-[1.15] font-semibold tabular-nums lg:truncate lg:text-sm lg:leading-normal">
          {hours}
          {status !== "ok" ? <span className="sr-only">{ts(status)}</span> : null}
        </p>
        {left ? (
          <p
            className={`text-xs leading-[1.15] font-semibold tabular-nums lg:text-sm lg:leading-5 ${left.ink}`}
          >
            {left.text}
          </p>
        ) : null}
      </div>
      <div className="min-h-0 flex-1" style={daySky}>
        <HourLines>
          <DayHours date={date} data={data} className="h-full" />
        </HourLines>
      </div>
    </li>
  );
}

const LINES = [3, 6, 9, 12, 15, 18, 21];

/** Hairlines every three hours, under the shifts. */
export function HourLines({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative h-full">
      {LINES.map((h) => (
        <span
          key={h}
          aria-hidden="true"
          className={`absolute inset-x-0 h-px ${h % 6 ? "bg-foreground/6" : "bg-foreground/12"}`}
          style={{ top: pct(h * 60) }}
        />
      ))}
      {children}
    </div>
  );
}

/** Phones: the week as seven small skies to choose from. */
export function WeekStrip({
  days,
  selected,
  onSelect,
  onFlick,
  data,
}: {
  days: string[];
  selected: string;
  onSelect: (d: string) => void;
  onFlick: (direction: 1 | -1) => void;
  data: CalendarData;
}) {
  const t = useTranslations("Calendar");
  const { bands, outline } = weekRuns(days, data);
  const flick = useFlick(onFlick);
  const at = days.indexOf(selected);
  return (
    <div
      role="group"
      aria-label={t("dayPickerLabel")}
      className="relative h-[7.25rem] touch-pan-y overflow-hidden rounded-[20px] bg-card shadow-card"
      {...flick}
    >
      <div className="grid h-full grid-cols-7">
        {days.map((d) => (
          <StripDay key={d} date={d} selected={d === selected} onSelect={onSelect} data={data} />
        ))}
      </div>
      <Bands runs={bands} className="bottom-1.5" />
      <FixOutline runs={outline} status={data.fixStatus} />
      {at >= 0 ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[calc(100%/7)] p-px transition-transform duration-200 ease-(--ease-out)"
          style={{ transform: `translateX(${at * 100}%)` }}
        >
          <span className="block size-full rounded-[18px] border-2 border-pick" />
        </span>
      ) : null}
    </div>
  );
}

function StripDay({
  date,
  selected,
  onSelect,
  data,
}: {
  date: string;
  selected: boolean;
  onSelect: (d: string) => void;
  data: CalendarData;
}) {
  const f = useFormat();
  const { segments, label, day, left } = useDay(date, data);
  const today = date === data.today;
  return (
    <button
      type="button"
      onClick={() => onSelect(date)}
      aria-pressed={selected}
      aria-current={today ? "date" : undefined}
      aria-label={label}
      className="@container flex flex-col items-center pt-1.5 focus-visible:rounded-[14px] focus-visible:-outline-offset-6"
    >
      <span lang="ja" className="text-xs leading-none text-muted">
        {f.kanji(date)}
      </span>
      <span
        className={`mt-1 grid h-6 min-w-6 place-items-center rounded-lg text-base leading-none tabular-nums ${today ? "bg-pick font-bold text-pick-ink" : "font-semibold"}`}
      >
        {Number(date.slice(8))}
      </span>
      <span
        className="relative mt-1 h-9 w-7 overflow-hidden rounded-md forced-color-adjust-none"
        style={daySky}
      >
        {day?.kind === "vacation" ? <span className="hatch absolute inset-0" /> : null}
        {segments.map((s) => (
          <span
            key={s.shift.id + s.from}
            className="absolute inset-x-0 min-h-1"
            style={{
              top: pct(s.from),
              height: pct(s.to - s.from),
              background: jobOf(data.jobs, s)?.color ?? "var(--muted)",
            }}
          />
        ))}
      </span>
      {left ? (
        <span
          className={`mt-1 text-[min(0.75rem,25cqi)] leading-none font-semibold tracking-[-0.03em] whitespace-nowrap tabular-nums ${left.ink}`}
        >
          {left.short}
        </span>
      ) : null}
    </button>
  );
}

/** Phones: one day of hours under the strip. */
export function PhoneDay({
  date,
  onFlick,
  data,
}: {
  date: string;
  onFlick: (direction: 1 | -1) => void;
  data: CalendarData;
}) {
  const t = useTranslations("Calendar");
  const sheets = useSheets();
  const { long, short, status, day } = useDay(date, data);
  const flick = useFlick(onFlick);
  return (
    <section
      aria-label={long}
      className="flex h-[calc(var(--frame)-124px)] touch-pan-y flex-col overflow-hidden rounded-[20px] bg-card shadow-card"
      {...flick}
    >
      <div className="flex min-h-17 items-center gap-x-2 pr-1.5 pl-4 max-[359px]:flex-wrap">
        <div className="min-w-0 flex-1">
          <h3 className="truncate leading-tight font-bold">{short}</h3>
          <DayHoursText date={date} data={data} />
          <DayLeft date={date} data={data} />
        </div>
        {status !== "ok" || day?.kind === "vacation" ? (
          <span
            className={`flex ${status === "ok" ? "max-[359px]:order-last max-[359px]:w-full max-[359px]:pb-1" : ""}`}
          >
            {status !== "ok" ? <StatusPill status={status} short /> : <VacationTag />}
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => sheets.openShift({ date })}
          aria-label={t("addOnDate", { date: long })}
          className={buttonClass("ghost", "icon", "shrink-0")}
        >
          <Plus className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 pb-2">
        <HourAxis
          minute={date === data.today ? data.minute : undefined}
          className="w-[3.25rem] shrink-0"
        />
        <div className="mr-2 min-w-0 flex-1 overflow-hidden rounded-xl" style={daySky}>
          <HourLines>
            <DayHours date={date} data={data} hint className="h-full" />
          </HourLines>
        </div>
      </div>
    </section>
  );
}
