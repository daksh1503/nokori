"use client";

import {
  AlertTriangle,
  BellRing,
  Briefcase,
  CalendarClock,
  CalendarDays,
  Flame,
  Plus,
  ShieldQuestion,
  Zap,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { PageHeader, useToday, useUser } from "@/components/app-shell";
import { Gauge } from "@/components/gauge";
import { useSheets } from "@/components/sheets";
import { StatusPill, statusBg, statusText } from "@/components/status-pill";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import type { DashboardStatus, Job, Shift, Window } from "@/lib/api";
import { addDays, weekday } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";

export function Dashboard() {
  const t = useTranslations("Dashboard");
  const user = useUser();
  const today = useToday();
  const status = useQuery("status", (api) => api.status());
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const shifts = useQuery(shiftsKey(today, addDays(today, 6)), (api) =>
    api.listShifts(today, addDays(today, 6)),
  );

  const header = (
    <PageHeader
      title={t("greeting", { name: user.displayName.split(" ")[0] || user.displayName })}
      action={
        status.data ? (
          <span className="rounded-full border border-border bg-card px-3 py-1 text-sm font-medium text-muted">
            {status.data.mode === "standard" ? t("modeStandard") : t("modeSafe")}
          </span>
        ) : null
      }
    />
  );

  if (status.error || jobs.error) {
    return (
      <>
        {header}
        <ErrorState
          error={status.error ?? jobs.error}
          onRetry={() => {
            status.refetch();
            jobs.refetch();
          }}
        />
      </>
    );
  }

  if (!status.data || !jobs.data) {
    return (
      <>
        {header}
        <Loading>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <Skeleton className="h-[420px] rounded-3xl" />
            <div className="grid gap-5">
              <Skeleton className="h-40 rounded-3xl" />
              <Skeleton className="h-40 rounded-3xl" />
            </div>
          </div>
        </Loading>
      </>
    );
  }

  const activeJobs = jobs.data.filter((j) => !j.archived);
  return (
    <>
      {header}
      {user.permitStatus === "none" ? (
        <p
          role="alert"
          className="mb-5 flex gap-3 rounded-2xl border border-caution/30 bg-caution-soft p-4 text-sm"
        >
          <AlertTriangle className="size-5 shrink-0 text-caution" aria-hidden="true" />
          {t("noPermit")}
        </p>
      ) : null}
      {activeJobs.length === 0 ? (
        <div className="mb-5">
          <EmptyState
            icon={<Briefcase className="size-6" />}
            title={t("noJobsTitle")}
            body={t("noJobsBody")}
            action={
              <Link href="/settings#jobs" className={buttonClass()}>
                <Plus className="size-4" aria-hidden="true" />
                {t("noJobsAction")}
              </Link>
            }
          />
        </div>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <HoursLeftCard status={status.data} />
        <div className="grid content-start gap-5">
          <BusiestCard window={status.data.busiest} buffer={status.data.safetyBufferMinutes} />
          <UpcomingCard status={status.data} />
          <AlertsCard status={status.data} />
        </div>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Next7Card status={status.data} shifts={shifts.data} jobs={jobs.data} />
        <QuickActions disabled={activeJobs.length === 0} />
      </div>
    </>
  );
}

function HoursLeftCard({ status }: { status: DashboardStatus }) {
  const t = useTranslations("Dashboard");
  const tc = useTranslations("Common");
  const f = useFormat();
  const m = status.today.binding;
  const w = status.currentWindow;
  const over = m.remainingMinutes < 0;
  const hasVacation = w.days.some((d) => d.kind === "vacation");
  const label = `${over ? t("over") : t("left")}: ${f.duration(m.remainingMinutes)}. ${f.meterRule(m)}. ${t(
    "used",
    {
      used: f.duration(m.usedMinutes),
      cap: f.duration(m.capMinutes),
    },
  )}`;

  return (
    <Card aria-labelledby="hours-left" className="relative overflow-hidden lg:self-start">
      <CardHeader
        id="hours-left"
        title={t("hoursLeftTitle")}
        icon={<Zap className="size-5" />}
        action={<StatusPill status={m.status} />}
      />
      <Gauge
        usedMinutes={m.usedMinutes}
        capMinutes={m.capMinutes}
        bufferMinutes={status.safetyBufferMinutes}
        status={m.status}
        label={label}
      >
        <span
          className={`text-5xl font-bold tracking-tight tabular-nums sm:text-6xl ${statusText[m.status]}`}
        >
          {f.duration(m.remainingMinutes)}
        </span>
        <span className="mt-1 text-base font-medium text-muted">
          {over ? t("over") : t("left")}
        </span>
      </Gauge>
      <div className="mt-2 space-y-1 text-center">
        <p className="text-lg font-semibold">{f.meterRule(m)}</p>
        <p className="text-sm text-muted">
          {tc("join", {
            a:
              m.rule === "vacation_daily_cap" && m.date
                ? f.date(m.date, "long")
                : t("windowLabel", {
                    range: f.range(status.today.windowStart, status.today.windowEnd),
                  }),
            b: t("used", { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) }),
          })}
        </p>
      </div>
      {status.mode === "standard" && hasVacation ? <StandardBars window={w} /> : null}
      <p className="mt-4 rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
        {t("bufferNote", { buffer: f.duration(status.safetyBufferMinutes) })}
      </p>
    </Card>
  );
}

/** Standard mode, window with vacation days: class-day hours and total as two bars (SPEC §12.3). */
function StandardBars({ window: w }: { window: Window }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const classCap = w.caps.find((c) => c.rule === "standard_class_day_cap");
  const totalCap = w.caps.find((c) => c.rule === "standard_total_cap");
  const bars = [
    classCap && { label: t("classDayBar"), m: classCap },
    totalCap && { label: t("totalBar"), m: totalCap },
  ].filter(Boolean) as { label: string; m: NonNullable<typeof classCap> }[];
  return (
    <div className="mt-5 grid gap-3">
      {bars.map(({ label, m }) => (
        <div key={label}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="font-medium">{label}</span>
            <span className="text-muted tabular-nums">
              {t("barValue", { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) })}
            </span>
          </div>
          <div
            className="h-2.5 overflow-hidden rounded-full bg-surface"
            role="meter"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={m.capMinutes}
            aria-valuenow={Math.min(m.usedMinutes, m.capMinutes)}
          >
            <div
              className={`h-full rounded-full ${statusBg[m.status]}`}
              style={{ width: `${Math.min(100, (m.usedMinutes / m.capMinutes) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function BusiestCard({ window: w, buffer }: { window: Window; buffer: number }) {
  const t = useTranslations("Dashboard");
  const tc = useTranslations("Common");
  const f = useFormat();
  const b = w.binding;
  return (
    <Card aria-labelledby="busiest">
      <CardHeader
        id="busiest"
        title={t("busiestTitle")}
        icon={<Flame className="size-5" />}
        action={w.totalMinutes ? <StatusPill status={w.status} /> : null}
      />
      {w.totalMinutes === 0 ? (
        <p className="text-sm text-muted">{t("busiestEmpty")}</p>
      ) : (
        <>
          <p className="text-3xl font-bold tabular-nums">
            {t("busiestTotal", { total: f.duration(w.totalMinutes) })}
          </p>
          <p className="mt-1 text-sm text-muted">
            {tc("join", { a: f.range(w.start, w.end), b: f.meterRule(b) })}
          </p>
          <p className={`mt-3 text-sm font-medium ${statusText[w.status]}`}>
            {b.remainingMinutes < 0
              ? t("busiestOver", { time: f.duration(b.remainingMinutes) })
              : b.bufferLeftMinutes >= 0
                ? t("busiestBuffer", { time: f.duration(b.bufferLeftMinutes) })
                : t("busiestIntoBuffer", { time: f.duration(buffer - b.remainingMinutes) })}
          </p>
          <WeekBars window={w} />
        </>
      )}
    </Card>
  );
}

/** Seven small bars, one per day of a window. */
function WeekBars({ window: w }: { window: Window }) {
  const f = useFormat();
  const max = Math.max(480, ...w.days.map((d) => d.minutes));
  return (
    <div className="mt-4 grid grid-cols-7 items-end gap-1.5" aria-hidden="true">
      {w.days.map((d) => (
        <div key={d.date} className="flex flex-col items-center gap-1">
          <div
            className={`flex h-14 w-full items-end overflow-hidden rounded-md ${d.kind === "vacation" ? "hatch bg-vacation" : "bg-surface"}`}
          >
            <div
              className={`w-full rounded-md ${statusBg[w.status]} opacity-80`}
              style={{ height: `${(d.minutes / max) * 100}%` }}
            />
          </div>
          <span className="text-[11px] text-muted">
            {f.date(d.date, "weekdayShort").slice(0, 2)}
          </span>
        </div>
      ))}
    </div>
  );
}

function UpcomingCard({ status }: { status: DashboardStatus }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const u = status.upcoming;
  const over = u.binding.remainingMinutes < 0;
  return (
    <Card aria-labelledby="upcoming">
      <CardHeader
        id="upcoming"
        title={t("upcomingTitle")}
        icon={<CalendarClock className="size-5" />}
        action={<StatusPill status={u.binding.status} />}
      />
      <p className={`text-xl font-bold ${statusText[u.binding.status]}`}>
        {over
          ? t("upcomingOver", {
              date: f.date(u.date, "weekday"),
              time: f.duration(u.binding.remainingMinutes),
            })
          : t("upcomingBody", {
              date: f.date(u.date, "weekday"),
              time: f.duration(u.binding.remainingMinutes),
            })}
      </p>
      <p className="mt-1 text-sm text-muted">{f.meterRule(u.binding)}</p>
    </Card>
  );
}

function AlertsCard({ status }: { status: DashboardStatus }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  return (
    <Card aria-labelledby="alerts">
      <CardHeader id="alerts" title={t("alertsTitle")} icon={<BellRing className="size-5" />} />
      {status.alerts.length === 0 ? (
        <p className="text-sm text-muted">{t("alertsEmpty")}</p>
      ) : (
        <ul className="grid gap-2">
          {status.alerts.map((a) => (
            <li key={a.from}>
              <Link
                href={{ pathname: "/calendar", query: { date: a.worstWindowStart } }}
                className={`flex min-h-11 items-start gap-3 rounded-2xl p-3 text-sm hover:opacity-90 ${a.status === "over" ? "bg-over-soft" : "bg-caution-soft"}`}
              >
                <AlertTriangle
                  className={`mt-0.5 size-4 shrink-0 ${statusText[a.status]}`}
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className={`block font-semibold ${statusText[a.status]}`}>
                    {a.status === "over"
                      ? t("alertOver", {
                          range: f.range(a.from, a.to),
                          time: f.duration(a.worst.remainingMinutes),
                        })
                      : t("alertCaution", {
                          range: f.range(a.from, a.to),
                          time: f.duration(a.worst.remainingMinutes),
                        })}
                  </span>
                  <span className="text-foreground">{f.meterRule(a.worst)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Next7Card({
  status,
  shifts,
  jobs,
}: {
  status: DashboardStatus;
  shifts?: Shift[];
  jobs: Job[];
}) {
  const t = useTranslations("Dashboard");
  const ts = useTranslations("Status");
  const tc = useTranslations("Common");
  const f = useFormat();
  const max = Math.max(480, ...status.next7.map((d) => d.minutes));
  const color = (id: string) => jobs.find((j) => j.id === id)?.color ?? "var(--muted)";
  return (
    <Card aria-labelledby="next7">
      <CardHeader
        id="next7"
        title={t("next7Title")}
        icon={<CalendarDays className="size-5" />}
        action={
          <Link
            href="/calendar"
            className="min-h-11 content-center rounded-lg px-2 text-sm font-semibold text-accent-strong hover:underline"
          >
            {t("openCalendar")}
          </Link>
        }
      />
      <ol className="grid grid-cols-7 gap-1.5 sm:gap-3">
        {status.next7.map((d) => {
          const dayShifts = (shifts ?? []).filter((s) => s.date === d.date);
          const isWeekend = [0, 6].includes(weekday(d.date));
          return (
            <li key={d.date}>
              <Link
                href={{ pathname: "/calendar", query: { date: d.date, view: "week" } }}
                aria-label={t("next7DayLabel", {
                  date: f.date(d.date, "long"),
                  time: f.duration(d.minutes),
                  status: ts(d.status),
                })}
                className="group flex flex-col items-center gap-1.5 rounded-2xl p-1 hover:bg-surface sm:p-2"
              >
                <span
                  className={`text-xs font-medium ${isWeekend ? "text-foreground" : "text-muted"}`}
                >
                  {f.date(d.date, "weekdayShort")}
                </span>
                <span className="text-lg font-bold tabular-nums">
                  {d.date.slice(8).replace(/^0/, "")}
                </span>
                <div
                  className={`relative flex h-24 w-full max-w-12 flex-col justify-end overflow-hidden rounded-xl ring-2 ring-inset ${
                    d.status === "over"
                      ? "ring-over"
                      : d.status === "caution"
                        ? "ring-caution/60"
                        : "ring-transparent"
                  } ${d.kind === "vacation" ? "hatch bg-vacation" : "bg-surface"}`}
                >
                  {dayShifts.length ? (
                    <div
                      className="flex w-full flex-col justify-end"
                      style={{ height: `${(d.minutes / max) * 100}%` }}
                    >
                      {dayShifts.map((s) => (
                        <div
                          key={s.id}
                          className="w-full first:rounded-t-lg"
                          style={{
                            background: color(s.jobId),
                            flexGrow: Math.max(1, s.workedMinutes),
                          }}
                        />
                      ))}
                    </div>
                  ) : d.minutes ? (
                    <div
                      className="w-full bg-muted/40"
                      style={{ height: `${(d.minutes / max) * 100}%` }}
                    />
                  ) : null}
                </div>
                <span
                  className={`text-xs tabular-nums ${d.minutes ? "font-semibold" : "text-muted"}`}
                >
                  {d.minutes ? f.duration(d.minutes) : tc("none")}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function QuickActions({ disabled }: { disabled: boolean }) {
  const t = useTranslations("Dashboard");
  const tn = useTranslations("Nav");
  const sheets = useSheets();
  return (
    <Card aria-labelledby="quick">
      <CardHeader id="quick" title={t("quickTitle")} />
      <div className="grid gap-2">
        <Button size="lg" onClick={() => sheets.openShift()} disabled={disabled}>
          <Plus className="size-5" aria-hidden="true" />
          {tn("addShift")}
        </Button>
        <Button size="lg" variant="secondary" onClick={() => sheets.openCheck()}>
          <ShieldQuestion className="size-5" aria-hidden="true" />
          {tn("checkShift")}
        </Button>
        <Link href="/calendar" className={buttonClass("secondary", "lg")}>
          <CalendarDays className="size-5" aria-hidden="true" />
          {t("openCalendar")}
        </Link>
      </div>
    </Card>
  );
}
