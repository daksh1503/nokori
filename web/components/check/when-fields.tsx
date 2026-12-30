"use client";

import { useTranslations } from "next-intl";

import type { DateString, TimeString } from "@/lib/api";

import { ClockField } from "./clock-field";
import { DayPlates } from "./day-plates";
import { endsNextDay } from "./question";

export type WhenValues = {
  date: DateString;
  start: TimeString;
  end: TimeString;
  /** Minutes as they were typed; "" for none. */
  breakMinutes: string;
};

/** The day, then the start and the end side by side, each with its clock. */
export function WhenFields({
  values,
  today,
  onChange,
  without,
}: {
  values: WhenValues;
  today: DateString;
  onChange: (patch: Partial<WhenValues>) => void;
  /** The shift that is being changed. */
  without?: string;
}) {
  const t = useTranslations("Shift");
  return (
    <div className="flex flex-col gap-1">
      <DayPlates
        value={values.date}
        today={today}
        without={without}
        onChange={(date) => onChange({ date })}
      />
      <div className="grid grid-cols-1 gap-x-3 gap-y-1 min-[21.875em]:grid-cols-2">
        <ClockField
          label={t("start")}
          value={values.start}
          onChange={(start) => onChange({ start })}
        />
        <ClockField
          label={endsNextDay(values) ? t("endNextDay") : t("end")}
          value={values.end}
          start="22:00"
          onChange={(end) => onChange({ end })}
        />
      </div>
    </div>
  );
}
