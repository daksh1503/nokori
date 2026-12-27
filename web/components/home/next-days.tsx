"use client";

import { Moon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import type { DayStatus, Job, Shift } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { pct, segmentsOn } from "@/lib/track";

const HOURS = [0, 6, 12, 18, 24];

/**
 * The next 7 days, one 24-hour track each: shifts at their real times, a
 * night shift carrying on into the row below. Hours per day come from the
 * API (`next7`).
 */
export function NextDays({
  days,
  shifts,
  jobs,
  minute,
  pending = false,
}: {
  days: DayStatus[];
  shifts?: Shift[];
  jobs: Job[];
  minute: number;
  /** Before the shifts arrive, a day must not be called free. */
  pending?: boolean;
}) {
  const t = useTranslations("Dashboard");
  const ts = useTranslations("Status");
  const f = useFormat();
  const job = (id: string) => jobs.find((j) => j.id === id);
  return (
    <section aria-labelledby="week" aria-busy={pending} inert={pending}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="week" className="text-2xl font-bold tracking-tight">
          {t("next7Title")}
        </h2>
        <Link
          href="/calendar?view=week"
          className="-mr-3 inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-accent-strong hover:bg-surface"
        >
          {t("openCalendar")}
        </Link>
      </div>
      <div
        aria-hidden="true"
        className="mt-2 hidden grid-cols-[84px_minmax(0,1fr)_72px] items-end gap-4 sm:grid"
      >
        <span />
        <span className="relative h-5 text-xs text-muted tabular-nums">
          {HOURS.map((h) => (
            <span
              key={h}
              className={`absolute ${h === 0 ? "" : h === 24 ? "-translate-x-full" : "-translate-x-1/2"}`}
              style={{ left: pct(h * 60) }}
            >
              {t("hourTick", { h })}
            </span>
          ))}
        </span>
        <span />
      </div>
      <ol className="mt-1 grid grid-cols-1 gap-0.5 sm:gap-1">
        {days.map((d, i) => {
          const segments = segmentsOn(shifts ?? [], d.date);
          const today = i === 0;
          return (
            <li key={d.date + i}>
              <Link
                href={{ pathname: "/calendar", query: { date: d.date, view: "week" } }}
                aria-label={t("next7DayLabel", {
                  date: f.date(d.date, "long"),
                  time: f.duration(d.minutes),
                  status: ts(d.status),
                })}
                className="group -mx-3 grid grid-cols-[44px_minmax(0,1fr)_60px] items-center gap-x-3 rounded-2xl px-3 py-2 transition-colors duration-150 hover:bg-card sm:grid-cols-[84px_minmax(0,1fr)_72px] sm:gap-x-4 sm:py-1.5"
              >
                <span className="flex flex-col sm:flex-row sm:items-center sm:gap-2.5">
                  <span
                    className={`grid size-9 place-items-center rounded-xl text-lg font-bold tabular-nums ${today ? "bg-foreground text-background" : ""}`}
                  >
                    {Number(d.date.slice(8))}
                  </span>
                  <span className="leading-tight max-sm:w-9 max-sm:text-center">
                    <span className="block text-xs font-medium sm:text-sm">
                      {f.date(d.date, "weekdayShort")}
                    </span>
                    <span lang="ja" className="block text-xs text-muted max-sm:hidden">
                      {f.kanji(d.date)}
                    </span>
                  </span>
                </span>
                <span className="min-w-0">
                  {/* Phones: words above a slim track, where blocks are too narrow for them. */}
                  <span className="mb-1.5 grid grid-cols-1 gap-0.5 text-sm sm:hidden">
                    {segments.length ? (
                      segments.map((s) => (
                        <span
                          key={s.shift.id + s.from}
                          className="flex min-w-0 items-center gap-1.5"
                        >
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: job(s.shift.jobId)?.color }}
                          />
                          <span className="truncate font-semibold">{job(s.shift.jobId)?.name}</span>
                          <span className="shrink-0 text-muted tabular-nums">
                            {s.continued
                              ? t("untilTime", { end: s.shift.end })
                              : t("shiftTime", { start: s.shift.start, end: s.shift.end })}
                          </span>
                        </span>
                      ))
                    ) : (
                      <span className="text-muted">
                        {pending
                          ? "\u00a0"
                          : d.kind === "vacation"
                            ? t("weekVacation")
                            : t("weekFree")}
                      </span>
                    )}
                  </span>
                  <span
                    className="relative block h-2.5 overflow-hidden rounded-full forced-color-adjust-none sm:h-12 sm:rounded-xl"
                    style={{ background: "var(--strip-x)" }}
                  >
                    {d.kind === "vacation" ? <span className="hatch absolute inset-0" /> : null}
                    {HOURS.slice(1, 4).map((h) => (
                      <span
                        key={h}
                        className="absolute inset-y-0 w-px bg-foreground/8 max-sm:hidden"
                        style={{ left: pct(h * 60) }}
                      />
                    ))}
                    {!segments.length && !pending ? (
                      <span className="absolute inset-0 hidden items-center justify-center text-sm text-foreground/75 sm:flex">
                        {d.kind === "vacation" ? t("weekVacation") : t("weekFree")}
                      </span>
                    ) : null}
                    {segments.map((s) => (
                      <span
                        key={s.shift.id + s.from}
                        className={`@container absolute inset-y-0 overflow-hidden text-white sm:inset-y-1 ${s.continued ? "rounded-r-lg" : s.continues ? "rounded-l-lg" : "rounded-lg"} ${s.shift.id.startsWith("pending-") ? "opacity-60" : ""}`}
                        style={{
                          left: pct(s.from),
                          width: pct(s.to - s.from),
                          background: job(s.shift.jobId)?.color ?? "var(--muted)",
                        }}
                      >
                        <span className="hidden h-full min-w-0 flex-col justify-center px-2.5 leading-tight @[72px]:sm:flex">
                          <span className="flex items-center gap-1 truncate text-sm font-semibold">
                            {s.continued || s.continues ? (
                              <Moon className="size-3 shrink-0" />
                            ) : null}
                            <span className="truncate">{job(s.shift.jobId)?.name}</span>
                          </span>
                          <span className="truncate text-xs tabular-nums">
                            {s.continued
                              ? t("untilTime", { end: s.shift.end })
                              : t("shiftTime", { start: s.shift.start, end: s.shift.end })}
                          </span>
                        </span>
                      </span>
                    ))}
                    {today ? (
                      <span
                        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground"
                        style={{ left: pct(minute) }}
                      />
                    ) : null}
                  </span>
                </span>
                <span className="text-right font-bold whitespace-nowrap tabular-nums max-sm:text-sm">
                  {d.minutes ? f.duration(d.minutes) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
