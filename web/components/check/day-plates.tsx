"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { useTimes } from "@/components/check-result";
import { PixelIcon } from "@/components/pixel-icon";
import type { DateString, Shift } from "@/lib/api";
import { addDays, startOfWeek } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";

import { tabStop } from "./shelf";

const MOST_MARKS = 2;

/**
 * One day out of a week of plates, Monday to Sunday; the arrows turn the week.
 * A day that has a shift carries a mark in the job's colour, and says so.
 */
export function DayPlates({
  value,
  today,
  onChange,
  without,
}: {
  value: DateString;
  today: DateString;
  onChange: (date: DateString) => void;
  /** The shift that is being changed: its own day gets no mark for it. */
  without?: string;
}) {
  const t = useTranslations("When");
  const ts = useTranslations("Shift");
  const f = useFormat();
  const name = useId();
  const chosen = value || today;
  const monday = startOfWeek(chosen);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const sunday = days[6]!;
  const shifts = useQuery(shiftsKey(monday, sunday), (api) => api.listShifts(monday, sunday));
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{ts("date")}</legend>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="btn w-12 !px-0"
          aria-label={t("previousWeek")}
          onClick={() => onChange(addDays(chosen, -7))}
        >
          <PixelIcon name="left" />
        </button>
        <span className="font-bold" aria-live="polite">
          {f.range(monday, sunday)}
        </span>
        <button
          type="button"
          className="btn w-12 !px-0"
          aria-label={t("nextWeek")}
          onClick={() => onChange(addDays(chosen, 7))}
        >
          <PixelIcon name="right" />
        </button>
      </div>
      <div className="mt-1 grid grid-cols-4 gap-0.5 min-[21.875em]:grid-cols-7">
        {days.map((d) => (
          <DayPlate
            key={d}
            name={name}
            date={d}
            isToday={d === today}
            isPicked={d === value}
            hasPicked={value !== ""}
            shifts={(shifts.data ?? []).filter((s) => s.date === d && s.id !== without)}
            onPick={() => onChange(d)}
          />
        ))}
      </div>
    </fieldset>
  );
}

function DayPlate({
  name,
  date,
  isToday,
  isPicked,
  hasPicked,
  shifts,
  onPick,
}: {
  name: string;
  date: DateString;
  isToday: boolean;
  isPicked: boolean;
  /** One of the days is picked. */
  hasPicked: boolean;
  shifts: Shift[];
  onPick: () => void;
}) {
  const t = useTranslations("When");
  const ts = useTranslations("Shift");
  const f = useFormat();
  const times = useTimes();
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const day = f.date(date, "weekday") + (isToday ? `, ${t("today")}` : "");
  return (
    <label className="choice min-w-0! flex-col gap-0! px-0! text-label">
      <input
        type="radio"
        name={name}
        value={date}
        checked={isPicked}
        tabIndex={tabStop(isPicked, hasPicked)}
        onChange={onPick}
        className="sr-only"
        aria-label={
          shifts.length ? ts("hasShift", { day, times: shifts.map(times).join(", ") }) : day
        }
      />
      <span aria-hidden="true">{f.date(date, "weekdayShort")}</span>
      <span
        aria-hidden="true"
        className={`text-read ${isToday ? "border-b-2 border-current" : ""}`}
      >
        {Number(date.slice(8))}
      </span>
      <span aria-hidden="true" className="flex h-2 gap-0.5">
        {shifts.slice(0, MOST_MARKS).map((s) => (
          <span
            key={s.id}
            className="h-2 w-2.5 border-2 border-key-ink"
            style={{ background: jobs.data?.find((j) => j.id === s.jobId)?.color }}
          />
        ))}
      </span>
    </label>
  );
}
