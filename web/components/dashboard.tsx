"use client";

import { AlertTriangle, Briefcase, ChevronRight, CircleAlert, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { useToday, useUser } from "@/components/app-shell";
import { Gauge } from "@/components/gauge";
import { Outlook, OutlookKey } from "@/components/outlook";
import { statusBg, statusText } from "@/components/status-pill";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import type { Alert, DashboardStatus, Job, Shift, Window } from "@/lib/api";
import { addDays, weekday } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";

/** A sheet of the planner: one elevation (a border), one radius. */
const sheet = "rounded-2xl border border-border bg-card";

/**
 * Home answers "Is next month OK?" first (SPEC §12.3): a one-sentence answer,
 * the 4-week outlook and the weeks to fix; then "Right now" (the gauge) and
 * the next 7 days.
 */
export function Dashboard() {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const user = useUser();
  const today = useToday();
  const status = useQuery("status", (api) => api.status());
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const shifts = useQuery(shiftsKey(today, addDays(today, 6)), (api) =>
    api.listShifts(today, addDays(today, 6)),
  );

  const dateLine = (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
      <span>{f.date(today, "long")}</span>
      {status.data ? (
        <Link
          href="/settings#limits"
          className="inline-flex min-h-9 items-center rounded-full border border-border px-3 font-medium hover:bg-card hover:text-foreground"
        >
          {status.data.mode === "standard" ? t("modeStandard") : t("modeSafe")}
        </Link>
      ) : null}
    </div>
  );

  if (status.error || jobs.error) {
    return (
      <>
        {dateLine}
        <h1 className="sr-only">{t("title")}</h1>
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
        {dateLine}
        <h1 className="sr-only">{t("title")}</h1>
        <Loading>
          <Skeleton className="mb-3 h-10 w-3/4 rounded-xl" />
          <Skeleton className="mb-8 h-5 w-1/2 rounded-lg" />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <Skeleton className="h-[380px] rounded-2xl" />
            <Skeleton className="h-[380px] rounded-2xl" />
          </div>
        </Loading>
      </>
    );
  }

  const s = status.data;
  const activeJobs = jobs.data.filter((j) => !j.archived);
  return (
    <>
      {dateLine}
      <Answer status={s} />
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
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
        <div className="grid gap-5">
          <section aria-labelledby="outlook" className={`${sheet} p-5 sm:p-6`}>
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="outlook" className="text-lg font-semibold">
                {t("outlookTitle")}
              </h2>
              <p className="text-sm text-muted">{t("outlookHint")}</p>
            </div>
            <Outlook days={s.outlook} bufferMinutes={s.safetyBufferMinutes} />
            <div className="mt-4 border-t border-rule pt-4">
              <OutlookKey capMinutes={s.today.binding.capMinutes} />
            </div>
          </section>
          <WeeksToFix alerts={s.alerts} />
        </div>
        <div className="grid gap-5">
          <RightNow status={s} />
          <ThisWeek status={s} shifts={shifts.data} jobs={jobs.data} />
        </div>
      </div>
    </>
  );
}

/** The page's headline: is the next month OK? Counts come from the API's alerts. */
function Answer({ status }: { status: DashboardStatus }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const over = status.alerts.filter((a) => a.status === "over").length;
  const tight = status.alerts.length - over;
  const busy = status.busiest;

  let title: string;
  let sub: string;
  if (over > 0) {
    title = t("answerOver", { count: over });
    sub = t("answerSubFix");
  } else if (tight > 0) {
    title = t("answerCaution", { count: tight });
    sub = t("answerSubCaution");
  } else if (busy.totalMinutes === 0) {
    title = t("answerEmpty");
    sub = t("answerSubEmpty");
  } else {
    title = t("answerOk");
    sub = t("answerSubOk", {
      range: f.range(busy.start, busy.end),
      total: f.duration(busy.totalMinutes),
    });
  }

  return (
    <header className="mb-7 max-w-3xl">
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em] text-balance sm:text-4xl">
        {over > 0 ? (
          <span className="underline decoration-over decoration-[3px] underline-offset-[6px]">
            {title}
          </span>
        ) : tight > 0 ? (
          <span className="highlighter">{title}</span>
        ) : (
          title
        )}
      </h1>
      <p className="mt-2 text-base text-muted sm:text-lg">{sub}</p>
    </header>
  );
}

/** Upcoming runs of windows at caution or over, each linking to its tightest week. */
function WeeksToFix({ alerts }: { alerts: Alert[] }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  if (alerts.length === 0) return null;
  return (
    <section aria-labelledby="fix" className={`${sheet} px-5 pt-5 pb-2 sm:px-6`}>
      <h2 id="fix" className="text-lg font-semibold">
        {t("fixTitle")}
      </h2>
      <ul className="mt-2 divide-y divide-rule">
        {alerts.map((a) => (
          <li key={a.from}>
            <Link
              href={{ pathname: "/calendar", query: { date: a.worstWindowStart, view: "week" } }}
              className="group -mx-2 flex min-h-16 items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface"
            >
              <CircleAlert
                className={`size-5 shrink-0 ${a.status === "over" ? "text-over" : "text-caution-mark"}`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {f.range(a.worstWindowStart, addDays(a.worstWindowStart, 6))}
                </span>
                <span className={`block text-sm ${statusText[a.status]}`}>
                  {a.status === "over"
                    ? t("fixOver", { time: f.duration(a.worst.remainingMinutes) })
                    : a.worst.remainingMinutes === 0
                      ? t("atLimit")
                      : t("fixCaution", { time: f.duration(a.worst.remainingMinutes) })}
                </span>
              </span>
              <span className="hidden text-sm text-muted tabular-nums sm:block">
                {t("dayUsed", {
                  used: f.duration(a.worst.usedMinutes),
                  cap: f.duration(a.worst.capMinutes),
                })}
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-muted group-hover:text-foreground"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "How much can I work right now?": the gauge for the 7 days up to today. */
function RightNow({ status }: { status: DashboardStatus }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const m = status.today.binding;
  const w = status.currentWindow;
  const over = m.remainingMinutes < 0;
  const hasVacation = w.days.some((d) => d.kind === "vacation");
  const label = `${over ? t("over") : t("left")}: ${f.duration(m.remainingMinutes)}. ${f.meterRule(m)}. ${t(
    "used",
    { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) },
  )}`;

  return (
    <section aria-labelledby="now" className={`${sheet} p-5 sm:p-6`}>
      <h2 id="now" className="text-lg font-semibold">
        {t("nowTitle")}
      </h2>
      <p className="text-sm text-muted">
        {m.rule === "vacation_daily_cap" && m.date
          ? f.date(m.date, "long")
          : t("nowWindow", { range: f.range(status.today.windowStart, status.today.windowEnd) })}
      </p>
      <div className="mt-3 flex items-center gap-5 lg:flex-col lg:gap-2">
        <div className="w-36 shrink-0 sm:w-40 lg:w-48">
          <Gauge
            usedMinutes={m.usedMinutes}
            capMinutes={m.capMinutes}
            bufferMinutes={status.safetyBufferMinutes}
            status={m.status}
            label={label}
          >
            <span
              className={`text-3xl font-bold tracking-tight tabular-nums lg:text-4xl ${statusText[m.status]}`}
            >
              {f.duration(m.remainingMinutes)}
            </span>
            <span className="text-sm font-medium text-muted">{over ? t("over") : t("left")}</span>
          </Gauge>
        </div>
        <div className="min-w-0 lg:text-center">
          <p className="font-semibold">{f.meterRule(m)}</p>
          <p className="text-sm text-muted tabular-nums">
            {t("used", { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) })}
          </p>
          <p className="mt-2 text-sm text-muted">
            {t("bufferNote", { buffer: f.duration(status.safetyBufferMinutes) })}
          </p>
        </div>
      </div>
      {status.mode === "standard" && hasVacation ? <StandardBars window={w} /> : null}
    </section>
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
    <div className="mt-5 grid gap-3 border-t border-rule pt-4">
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

/** The next 7 days as a planner page: one ruled row per day with its shifts. */
function ThisWeek({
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
  const f = useFormat();
  const job = (id: string) => jobs.find((j) => j.id === id);
  return (
    <section aria-labelledby="week" className={`${sheet} px-5 pt-5 pb-2 sm:px-6`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="week" className="text-lg font-semibold">
          {t("next7Title")}
        </h2>
        <Link
          href="/calendar"
          className="-mr-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-accent-strong hover:underline"
        >
          {t("openCalendar")}
        </Link>
      </div>
      <ol className="divide-y divide-rule">
        {status.next7.map((d, i) => {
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
                className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface"
              >
                <span className="w-10 shrink-0 text-center leading-tight">
                  <span
                    className={`block text-xs ${i === 0 ? "font-semibold text-accent-strong" : isWeekend ? "text-foreground" : "text-muted"}`}
                  >
                    {i === 0 ? t("weekToday") : f.date(d.date, "weekdayShort")}
                  </span>
                  <span className="block text-lg font-bold tabular-nums">
                    {d.date.slice(8).replace(/^0/, "")}
                  </span>
                </span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  {dayShifts.length === 0 ? (
                    <span className="text-sm text-muted">
                      {d.minutes > 0
                        ? t("weekOvernight")
                        : d.kind === "vacation"
                          ? t("weekVacation")
                          : t("weekFree")}
                    </span>
                  ) : (
                    dayShifts.map((s) => (
                      <span key={s.id} className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span
                          className="h-3.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: job(s.jobId)?.color ?? "var(--muted)" }}
                          aria-hidden="true"
                        />
                        <span className="font-medium">{job(s.jobId)?.name}</span>
                        <span className="shrink-0 text-muted tabular-nums">
                          {t("shiftTime", { start: s.start, end: s.end })}
                        </span>
                      </span>
                    ))
                  )}
                </span>
                <span
                  className={`shrink-0 text-sm tabular-nums ${d.minutes ? "font-semibold" : "text-muted"}`}
                >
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
