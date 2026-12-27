"use client";

import { Moon, MoveHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { TextField } from "@/components/ui/field";
import { SheetHeader, SheetSky } from "@/components/ui/sheet";
import type { Job, ShiftCheck } from "@/lib/api";
import { addDays, isValidDate, isValidTime } from "@/lib/dates";
import { useLatest, useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";
import { minuteOf } from "@/lib/track";
import { clockAfter } from "@/lib/clock";
import { useUser } from "@/components/app-shell";

import { DayStrip, type Marks } from "./day-strip";
import { placeShifts, spanOf, timesOf } from "./strip";

export type When = { date: string; start: string; end: string };

/**
 * Where the check's max safe and legal lengths end on the strip. They depend
 * on the date, start and break but not on the end, so they stay up while the
 * end is dragged and hide while the answer for a new start is on its way.
 */
export function useMarks(
  live: { check?: ShiftCheck; loading: boolean },
  { date, start }: When,
  breakMinutes: number,
): Marks | undefined {
  const { timezone } = useUser();
  const key = `${date} ${start} ${breakMinutes}`;
  const [held, setHeld] = useState<{ key: string; check: ShiftCheck }>();
  if (live.check && !live.loading && (held?.check !== live.check || held.key !== key))
    setHeld({ key, check: live.check });
  if (!held || held.key !== key || held.check.overlaps.length || !isValidTime(start))
    return undefined;
  const after = (worked: number) => clockAfter(date, start, breakMinutes + worked, timezone);
  return { safe: after(held.check.maxSafeMinutes), legal: after(held.check.legalMaxMinutes) };
}

/**
 * The top of both shift sheets, on the sky at the hour the shift starts: the
 * date and times as fields, and the same shift on a strip of the day.
 */
export function Planner({
  id,
  when,
  errors = {},
  onChange,
  jobs,
  job,
  except,
  marks,
}: {
  /** Prefix for the field ids. */
  id: string;
  when: When;
  errors?: Partial<Record<keyof When, string>>;
  onChange: (patch: Partial<When>) => void;
  jobs: Job[];
  job?: Job;
  /** The shift being edited: not shown among the saved ones. */
  except?: string;
  marks?: Marks;
}) {
  const t = useTranslations("Shift");
  const { start, end } = when;
  const date = isValidDate(when.date) ? when.date : "";
  const from = date ? addDays(date, -1) : "";
  const to = date ? addDays(date, 1) : "";
  const near = useLatest(
    useQuery(date ? shiftsKey(from, to) : null, (api) => api.listShifts(from, to)).data,
  );
  const others = useMemo(
    () => (date ? placeShifts(near ?? [], date, except) : []),
    [near, date, except],
  );
  const span = isValidTime(start) && isValidTime(end) ? spanOf(start, end) : undefined;
  const overnight = !!span && span.to > 1440;
  const minute = isValidTime(start) ? minuteOf(start) : 0;
  const problem = errors.date ?? errors.start ?? errors.end;
  const line = `${id}-line`;
  // The picker's icon gives way to the figures on narrow screens.
  const big =
    "text-lg font-semibold tabular-nums [&::-webkit-calendar-picker-indicator]:ml-0 [&::-webkit-calendar-picker-indicator]:opacity-70 max-[359px]:px-2.5! max-[359px]:[&::-webkit-calendar-picker-indicator]:hidden";

  return (
    <SheetSky minute={minute}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.35fr_1fr_1fr]">
        <div className="max-sm:col-span-2">
          <TextField
            tone="sky"
            id={`${id}-date`}
            type="date"
            label={t("date")}
            value={when.date}
            max="9999-12-31"
            required
            aria-invalid={errors.date ? true : undefined}
            aria-describedby={errors.date ? line : undefined}
            onChange={(e) => onChange({ date: e.target.value })}
            className={big}
          />
        </div>
        <TextField
          tone="sky"
          id={`${id}-start`}
          type="time"
          label={t("start")}
          value={start}
          required
          aria-invalid={errors.start ? true : undefined}
          aria-describedby={errors.start ? line : undefined}
          onChange={(e) => onChange({ start: e.target.value })}
          className={big}
        />
        <TextField
          tone="sky"
          id={`${id}-end`}
          type="time"
          label={t("end")}
          value={end}
          required
          aria-invalid={errors.end ? true : undefined}
          aria-describedby={errors.end ? line : `${id}-overnight`}
          onChange={(e) => onChange({ end: e.target.value })}
          className={big}
        />
      </div>
      {/* One line that is always there, so a night shift or an error moves nothing. */}
      <div className="mt-3 mb-2 flex h-5 items-center justify-between gap-3 text-sm">
        {problem ? (
          <span id={line} role="alert" className="truncate font-semibold">
            {problem}
          </span>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 text-deck-muted" aria-hidden="true">
            <MoveHorizontal className="size-4 shrink-0" />
            <span className="truncate">{t("stripHint")}</span>
          </span>
        )}
        {span ? (
          <span className="ml-auto font-semibold tabular-nums" data-testid="range">
            {t("range", { start, end })}
          </span>
        ) : null}
        <span
          id={`${id}-overnight`}
          className="flex shrink-0 items-center gap-1.5 font-semibold empty:hidden"
        >
          {overnight ? (
            <>
              <Moon className="size-3.5" aria-hidden="true" />
              {t("endsNextDay")}
            </>
          ) : null}
        </span>
      </div>
      <DayStrip
        date={date || "2026-01-01"}
        span={span}
        color={job?.color}
        name={job?.name}
        others={others}
        jobs={jobs}
        marks={marks}
        onChange={(s) => onChange(timesOf(s))}
      />
    </SheetSky>
  );
}

/** The sheet's title bar, on the same sky as the planner under it. */
export function PlannerHeader({ start }: { start: string }) {
  return <SheetHeader minute={isValidTime(start) ? minuteOf(start) : 0} />;
}
