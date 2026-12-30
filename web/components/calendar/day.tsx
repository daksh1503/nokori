"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { DayHours, daySky, HourAxis } from "@/components/calendar/hours";
import {
  DayHoursText,
  DayLeft,
  ShiftCard,
  useDay,
  VacationTag,
  type CalendarData,
} from "@/components/calendar/shared";
import { HourLines } from "@/components/calendar/week";
import { useSheets } from "@/components/sheets";
import { StatusPill } from "@/components/status-pill";
import { Button, buttonClass } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";

/** The day you picked, beside the month: its hours drawn from midnight to midnight. */
export function DayPanel({
  date,
  data,
  className = "",
}: {
  date: string;
  data: CalendarData;
  className?: string;
}) {
  const t = useTranslations("Calendar");
  const sheets = useSheets();
  const { day, status, long } = useDay(date, data);
  return (
    <section
      aria-label={long}
      className={`h-(--grid) flex-col rounded-[20px] bg-card p-4 shadow-card ${className}`}
    >
      <h2 className="text-xl leading-tight font-bold tracking-tight">{long}</h2>
      <div className="mt-1">
        <DayHoursText date={date} data={data} />
      </div>
      <div className="mt-1">
        <DayLeft date={date} data={data} />
      </div>
      <p className="mt-2.5 flex min-h-6 flex-wrap items-center gap-1.5">
        {day ? <StatusPill status={status} /> : null}
        {day?.kind === "vacation" ? <VacationTag /> : null}
      </p>
      <div className="mt-3 flex min-h-0 flex-1">
        <HourAxis
          minute={date === data.today ? data.minute : undefined}
          className="-ml-2 w-[52px] shrink-0"
        />
        <div className="min-w-0 flex-1 overflow-hidden rounded-2xl" style={daySky}>
          <HourLines>
            <DayHours date={date} data={data} hint className="h-full" />
          </HourLines>
        </div>
      </div>
      <Button className="mt-4 w-full" onClick={() => sheets.openShift({ date })}>
        <Plus className="size-4" aria-hidden="true" />
        {t("addOnDay")}
      </Button>
    </section>
  );
}

/** Phones and tablets: the day you picked, docked above the bar at the bottom. */
export function DayDock({
  date,
  data,
  className = "",
}: {
  date: string;
  data: CalendarData;
  className?: string;
}) {
  const t = useTranslations("Calendar");
  const sheets = useSheets();
  const { day, segments, status, long, short } = useDay(date, data);
  return (
    <section
      aria-label={long}
      className={`sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 min-h-(--panel) flex-col rounded-[20px] bg-card p-2 shadow-card ring-1 ring-border [@media(max-height:500px)]:static ${className}`}
    >
      <div className="flex min-h-12 flex-wrap items-center gap-x-2 pl-2">
        <div className="min-w-[6.5rem] flex-1">
          <h2 className="truncate leading-tight font-bold">
            <span className="sm:hidden">{short}</span>
            <span className="max-sm:hidden">{long}</span>
          </h2>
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
        {segments.length ? (
          <button
            type="button"
            onClick={() => sheets.openShift({ date })}
            aria-label={t("addOnDate", { date: long })}
            className={buttonClass("ghost", "icon", "shrink-0")}
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div className="mt-2 flex flex-1 flex-wrap items-stretch gap-2">
        {segments.map((s) => (
          <ShiftCard key={s.shift.id + s.from} segment={s} data={data} />
        ))}
        {!data.byDate ? <Skeleton className="min-h-14 flex-1" /> : null}
        {data.byDate && !segments.length ? (
          <Button
            variant="secondary"
            className="min-h-14 flex-1 border-dashed"
            onClick={() => sheets.openShift({ date })}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("addOnDay")}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
