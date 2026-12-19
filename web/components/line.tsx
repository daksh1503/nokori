"use client";

import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import type { DayStatus, Job, OutlookDay, Shift, Status } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { dotHours, fillPercent, stationMeter } from "@/lib/line";

/** Line colour per status: teal while there is room, amber inside the buffer, red over. */
export const lineColor: Record<Status, string> = {
  ok: "var(--accent)",
  caution: "var(--caution-mark)",
  over: "var(--over)",
};

/**
 * The next 4 weeks as stations on a train line (SPEC §9.2). Each station is
 * the tightest 7-day window of its week; tapping it opens that week in the
 * calendar with the fix banner.
 */
export function WeekLine({ stations }: { stations: OutlookDay[] }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  return (
    <ol className="relative">
      {stations.map((d, i) => {
        const m = stationMeter(d);
        const daily = m.rule === "vacation_daily_cap" && m.date;
        const range = f.range(d.windowStart, d.date);
        const note =
          m.status === "over"
            ? daily
              ? t("dailyOver", {
                  date: f.date(m.date!, "weekday"),
                  cap: f.duration(m.capMinutes),
                  time: f.duration(-m.remainingMinutes),
                })
              : t("lineOver", { time: f.duration(-m.remainingMinutes) })
            : m.status === "caution"
              ? m.remainingMinutes === 0
                ? t("lineAtLimit")
                : t("fixCaution", { time: f.duration(m.remainingMinutes) })
              : t("lineSpare", { time: f.duration(m.remainingMinutes) });
        const color = lineColor[m.status];
        const next = stations[i + 1];
        return (
          <li key={d.date} className="relative">
            {/* The track: this station's colour down to the next one. */}
            {next ? (
              <span
                aria-hidden="true"
                className="absolute top-1/2 left-[19px] h-full w-2 rounded-full"
                style={{
                  background: `linear-gradient(${color} 0 50%, ${lineColor[stationMeter(next).status]} 50%)`,
                }}
              />
            ) : null}
            <Link
              href={{
                pathname: "/calendar",
                query: { date: m.date ?? d.windowStart, fix: d.date },
              }}
              aria-label={`${range}: ${t("dayUsed", { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) })}. ${note}`}
              className="group relative -mx-2 flex min-h-16 items-center gap-4 rounded-2xl px-2 py-2 hover:bg-surface"
            >
              <span
                aria-hidden="true"
                className={`z-10 grid size-[46px] shrink-0 place-items-center rounded-full border-[5px] text-sm font-extrabold tabular-nums ${
                  m.status === "over" ? "text-over-foreground" : "bg-card"
                }`}
                style={{
                  borderColor: color,
                  background: m.status === "over" ? color : undefined,
                }}
              >
                {dotHours(m)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{range}</span>
                <span
                  className={`block text-sm ${
                    m.status === "over"
                      ? "text-over"
                      : m.status === "caution"
                        ? "text-caution"
                        : "text-muted"
                  }`}
                >
                  {note}
                </span>
              </span>
              <span aria-hidden="true" className="w-20 shrink-0 sm:w-28">
                <span className="block h-2 overflow-hidden rounded-full bg-surface">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${fillPercent(m)}%`, background: color }}
                  />
                </span>
                <span className="mt-1 block text-right text-xs font-bold tabular-nums">
                  {t("dayUsed", { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) })}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The next 7 days as a route: one stop per day, ringed in the colours of
 * the jobs worked that day; today is filled.
 */
export function Route({
  days,
  shifts,
  jobs,
}: {
  days: DayStatus[];
  shifts?: Shift[];
  jobs: Job[];
}) {
  const t = useTranslations("Dashboard");
  const ts = useTranslations("Status");
  const f = useFormat();
  const color = (id: string) => jobs.find((j) => j.id === id)?.color ?? "var(--muted)";
  return (
    <ol className="relative flex justify-between">
      <span
        aria-hidden="true"
        className="absolute top-[13px] right-5 left-5 h-1 rounded-full bg-border"
      />
      {days.map((d, i) => {
        const jobIds = [
          ...new Set((shifts ?? []).filter((s) => s.date === d.date).map((s) => s.jobId)),
        ];
        const first = jobIds[0];
        const second = jobIds[1];
        return (
          <li key={d.date} className="relative z-10 w-11 text-center">
            <Link
              href={{ pathname: "/calendar", query: { date: d.date, view: "week" } }}
              aria-label={t("next7DayLabel", {
                date: f.date(d.date, "long"),
                time: f.duration(d.minutes),
                status: ts(d.status),
              })}
              className="flex min-h-11 flex-col items-center rounded-xl pb-1 hover:bg-surface"
            >
              <span
                aria-hidden="true"
                className="size-[30px] rounded-full border-[5px]"
                style={{
                  borderColor:
                    i === 0 ? "var(--foreground)" : first ? color(first) : "var(--border)",
                  background: i === 0 ? "var(--foreground)" : "var(--card)",
                  boxShadow: second ? `0 0 0 3px ${color(second)}` : undefined,
                }}
              />
              <span className="mt-1.5 text-xs text-muted">
                {i === 0 ? t("weekToday") : f.date(d.date, "weekdayShort")}
              </span>
              <span className="text-xs font-bold tabular-nums">
                {d.minutes ? f.duration(d.minutes) : t("routeFree")}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
