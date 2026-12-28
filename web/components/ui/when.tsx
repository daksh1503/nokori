"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import type { DateString } from "@/lib/api";
import { addDays, startOfWeek } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { finishTime, readTime, stepTime } from "@/lib/time-entry";

import { FieldWrap, describedBy } from "./field";

/**
 * A 24-hour time with a key on each side for half an hour less or more. It can
 * also be typed. While the text is not a complete time, the value is "".
 */
export function TimeField({
  label,
  value,
  onChange,
  hint,
  error,
  start,
}: {
  label: string;
  value: string;
  onChange: (time: string) => void;
  hint?: ReactNode;
  error?: ReactNode;
  /** Where the keys start when the field is empty. */
  start?: string;
}) {
  const t = useTranslations("When");
  const id = useId();
  // Text that is not a time yet; null while the field shows the value.
  const [draft, setDraft] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const step = (by: 1 | -1) => {
    setDraft(null);
    onChange(stepTime(value, by, start));
  };
  const unread = left && draft !== null && draft.trim() !== "";
  const problem = error ?? (unread ? t("timeError") : undefined);
  return (
    <FieldWrap id={id} label={label} hint={hint} error={problem}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="btn w-12 shrink-0 !px-0"
          aria-label={t("earlier", { label })}
          onClick={() => step(-1)}
        >
          <PixelIcon name="minus" />
        </button>
        <input
          id={id}
          className="field min-w-0 flex-1 !px-0 text-center text-lead font-bold"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          value={draft ?? value}
          aria-invalid={problem ? true : undefined}
          aria-describedby={describedBy(id, hint, problem)}
          onChange={(e) => {
            const time = readTime(e.target.value);
            setLeft(false);
            setDraft(time ? null : e.target.value);
            if (time !== value) onChange(time);
          }}
          onBlur={() => {
            if (draft === null) return;
            const time = finishTime(draft);
            setLeft(true);
            if (time) {
              setDraft(null);
              onChange(time);
            }
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            step(e.key === "ArrowUp" ? 1 : -1);
          }}
        />
        <button
          type="button"
          className="btn w-12 shrink-0 !px-0"
          aria-label={t("later", { label })}
          onClick={() => step(1)}
        >
          <PixelIcon name="plus" />
        </button>
      </div>
    </FieldWrap>
  );
}

/** One day out of a week of plates, Monday to Sunday; the arrows turn the week. */
export function DayField({
  label,
  value,
  onChange,
  today,
}: {
  label: ReactNode;
  value: DateString;
  onChange: (date: DateString) => void;
  today: DateString;
}) {
  const t = useTranslations("When");
  const { date, range } = useFormat();
  const name = useId();
  const monday = startOfWeek(value || today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-tight font-bold">{label}</legend>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="btn w-12 !px-0"
          aria-label={t("previousWeek")}
          onClick={() => onChange(addDays(value || today, -7))}
        >
          <PixelIcon name="left" />
        </button>
        <span className="font-bold" aria-live="polite">
          {range(days[0]!, days[6]!)}
        </span>
        <button
          type="button"
          className="btn w-12 !px-0"
          aria-label={t("nextWeek")}
          onClick={() => onChange(addDays(value || today, 7))}
        >
          <PixelIcon name="right" />
        </button>
      </div>
      <div className="mt-1 grid grid-cols-4 gap-0.5 min-[350px]:grid-cols-7">
        {days.map((d) => (
          <label key={d} className="choice min-w-0! flex-col gap-0! px-0! text-label">
            <input
              type="radio"
              name={name}
              value={d}
              checked={d === value}
              onChange={() => onChange(d)}
              className="sr-only"
              aria-label={d === today ? `${date(d, "weekday")}, ${t("today")}` : date(d, "weekday")}
            />
            <span aria-hidden="true">{date(d, "weekdayShort")}</span>
            <span
              aria-hidden="true"
              className={`text-read ${d === today ? "border-b-2 border-current" : ""}`}
            >
              {Number(d.slice(8))}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
