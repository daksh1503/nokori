"use client";

import { useTranslations } from "next-intl";

import type { DateString, VacationPeriod } from "@/lib/api";
import { addMonths, formatDate } from "@/lib/dates";
import { useFormat } from "@/lib/format";

import { monthsOf, placeIn, yearsToShow } from "./year";

/**
 * The academic year, April to March, with the vacation periods lit and today
 * marked. A picture of the list beside it, so it is hidden from screen readers.
 */
export function YearStrip({
  today,
  periods,
}: {
  today: DateString;
  periods: readonly Pick<VacationPeriod, "id" | "label" | "startDate" | "endDate">[];
}) {
  return (
    <div aria-hidden="true" className="grid gap-6">
      {yearsToShow(today, periods).map((start) => (
        <Year key={start} start={start} today={today} periods={periods} />
      ))}
    </div>
  );
}

function Year({
  start,
  today,
  periods,
}: {
  start: DateString;
  today: DateString;
  periods: Parameters<typeof YearStrip>[0]["periods"];
}) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const months = monthsOf(start);
  const now = placeIn(start, today, today);
  return (
    <div>
      <div className="flex h-6 items-start justify-between text-sm">
        <span className="font-semibold">
          {t("academicYear", {
            from: f.date(start, "monthYear"),
            to: f.date(addMonths(start, 11), "monthYear"),
          })}
        </span>
      </div>
      <div className="relative mt-5">
        {/* One cell a month; class time is plain, vacations are lit. */}
        <div className="relative h-18 overflow-hidden rounded-2xl bg-[linear-gradient(to_bottom,var(--year-top),var(--year-low))]">
          {months.slice(1).map((m) => (
            <span
              key={m}
              className="absolute inset-y-0 w-px bg-deck-line"
              style={{ left: `${placeIn(start, m, m)!.left}%` }}
            />
          ))}
          {now ? (
            <span
              className="absolute inset-y-0 left-0 bg-(--year-past)"
              style={{ width: `${now.left}%` }}
            />
          ) : null}
          {periods.map((p) => {
            const at = placeIn(start, p.startDate, p.endDate);
            return at ? (
              <span
                key={p.id}
                className="@container absolute inset-y-1.5 overflow-hidden rounded-xl bg-[linear-gradient(to_bottom,#a9d2ff,#e4f1ff)] shadow-[0_0_18px_rgb(150_205_255/0.55)]"
                style={{ left: `${at.left}%`, width: `max(8px, ${at.width}%)` }}
              >
                {/* The same hatching vacation days have everywhere, in day colours. */}
                <span className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(47_74_134/0.14)_6px_8px)]" />
                <span className="absolute inset-0 hidden items-center px-2 text-sm leading-tight font-bold text-[#16264f] @[60px]:flex">
                  <span className="line-clamp-2">{p.label || t("vacationUnnamed")}</span>
                </span>
              </span>
            ) : null;
          })}
        </div>
        {now ? (
          <>
            <span
              className="absolute -top-1.5 h-21 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
              style={{ left: `${now.left}%` }}
            />
            <span
              className="absolute top-0 h-18 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_2px_rgb(8_15_42/0.7)]"
              style={{ left: `${now.left}%` }}
            />
            <span
              className="absolute -top-6 text-xs font-bold whitespace-nowrap"
              style={{
                left: `${now.left}%`,
                transform: `translateX(-${Math.round(now.left)}%)`,
              }}
            >
              {t("today")}
            </span>
          </>
        ) : null}
        <div className="relative mt-2 h-4 text-xs text-muted">
          {months.map((m, i) => (
            <span
              key={m}
              className={`absolute pl-1 ${i % 2 ? "max-sm:hidden" : ""}`}
              style={{ left: `${placeIn(start, m, m)!.left}%` }}
            >
              {formatDate(f.locale, m, { month: "short" })}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
