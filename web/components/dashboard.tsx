"use client";

import { AlertOctagon, AlertTriangle, ArrowRight, Briefcase, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { useToday, useUser } from "@/components/app-shell";
import { Route, WeekLine } from "@/components/line";
import { NightLine, SceneMotionToggle, useSceneMotion } from "@/components/scene";
import { statusBg } from "@/components/status-pill";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import type { DashboardStatus, Job, Shift, Window } from "@/lib/api";
import { addDays, weekday } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { stationMeter, stations as pickStations } from "@/lib/line";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";

/** A plain section below the board: heading, then content, no box. */
const quiet = "border-t border-border pt-5";

/**
 * Home answers "Is next month OK?" first (SPEC §12.3), in the train-line
 * style (SPEC §9.1): a departure board with the answer and the weeks to fix,
 * the 4 weeks as stations, then this week's route and the next 7 days.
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

  const dateLine = <p className="mb-4 text-sm text-muted">{f.date(today, "long")}</p>;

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
  const line = pickStations(s.outlook);
  const firstOver = line.find((d) => stationMeter(d).status === "over");
  const hasVacation = s.currentWindow.days.some((d) => d.kind === "vacation");
  return (
    <>
      {dateLine}
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
        <div className="grid gap-8">
          <Board status={s} />
          {user.permitStatus === "none" ? (
            <p
              role="alert"
              className="flex gap-3 rounded-2xl border border-caution/30 bg-caution-soft p-4 text-sm"
            >
              <AlertTriangle className="size-5 shrink-0 text-caution" aria-hidden="true" />
              {t("noPermit")}
            </p>
          ) : null}
          {activeJobs.length === 0 ? (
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
          ) : null}
          <section aria-labelledby="line">
            <h2 id="line" className="text-lg font-bold">
              {t("lineTitle")}
            </h2>
            <p className="mb-3 text-sm text-muted">
              {t("lineHint", { cap: f.duration(s.today.binding.capMinutes) })}
            </p>
            <WeekLine stations={line} />
            {firstOver ? (
              <Link
                href={{
                  pathname: "/calendar",
                  query: {
                    date: firstOver.binding.date ?? firstOver.windowStart,
                    fix: firstOver.date,
                  },
                }}
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground px-5 font-bold text-background transition-transform duration-150 ease-out hover:opacity-90 active:scale-[0.97] sm:w-auto"
              >
                {t("fixButton", { range: f.range(firstOver.windowStart, firstOver.date) })}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            {s.mode === "standard" && hasVacation ? (
              <StandardBars window={s.currentWindow} />
            ) : null}
          </section>
        </div>
        <div className="grid gap-8">
          <section
            aria-labelledby="route"
            className="rounded-3xl border border-border bg-card px-2 py-4 sm:p-5"
          >
            <h2 id="route" className="mb-4 px-1 text-lg font-bold">
              {t("routeTitle")}
            </h2>
            <Route days={s.next7} shifts={shifts.data} jobs={jobs.data} />
          </section>
          <ThisWeek status={s} shifts={shifts.data} jobs={jobs.data} />
        </div>
      </div>
    </>
  );
}

/**
 * The departure board: the page's headline (is the next month OK?), one line
 * of evidence, then a chip per week to fix and how much room there is today.
 * Counts and totals come from the API's alerts and meters.
 */
function Board({ status }: { status: DashboardStatus }) {
  const t = useTranslations("Dashboard");
  const ts = useTranslations("Status");
  const f = useFormat();
  const over = status.alerts.filter((a) => a.status === "over").length;
  const tight = status.alerts.length - over;
  const busy = status.busiest;
  const now = status.today.binding;
  const [paused, toggleMotion] = useSceneMotion();

  let title: string;
  let sub: string;
  const first = status.alerts.find((a) => a.status === "over");
  if (over > 0 && first) {
    title = t("answerOver", { count: over });
    sub = t("answerSubFix", {
      range: f.range(first.worstWindowStart, addDays(first.worstWindowStart, 6)),
      time: f.duration(first.worst.remainingMinutes),
    });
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
    <header className="relative overflow-hidden rounded-3xl bg-board p-6 pb-28 text-board-ink sm:p-8 sm:pb-32">
      <NightLine
        paused={paused}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full sm:h-28"
      />
      <SceneMotionToggle
        paused={paused}
        onToggle={toggleMotion}
        className="absolute right-3 bottom-3 text-board-muted hover:bg-board-chip hover:text-board-ink"
      />
      <p className="relative pr-10 text-sm text-board-muted">
        {t("boardLabel")}
        {" · "}
        <Link href="/settings#limits" className="underline-offset-4 hover:underline">
          {status.mode === "standard" ? t("modeStandard") : t("modeSafe")}
        </Link>
      </p>
      <h1 className="relative mt-2 text-[1.9rem] leading-[1.08] font-extrabold tracking-[-0.025em] text-balance sm:text-[2.6rem]">
        {title}
      </h1>
      <p className="relative mt-3 max-w-2xl text-board-muted">{sub}</p>
      <ul className="relative mt-5 flex flex-wrap gap-2">
        <li className="rounded-lg bg-board-chip px-3 py-1.5 text-sm font-bold tabular-nums">
          {now.remainingMinutes < 0
            ? t("nowChipOver", { time: f.duration(-now.remainingMinutes) })
            : t("nowChip", { time: f.duration(now.remainingMinutes) })}
        </li>
        {status.alerts.map((a) => {
          const end = addDays(a.worstWindowStart, 6);
          return (
            <li key={a.from}>
              <Link
                href={{
                  pathname: "/calendar",
                  query: { date: a.worstWindowStart, fix: end },
                }}
                aria-label={t("chipLabelFull", {
                  range: f.range(a.worstWindowStart, end),
                  used: f.duration(a.worst.usedMinutes),
                  status: ts(a.status),
                })}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold tabular-nums ${
                  a.status === "over"
                    ? "bg-board-over text-board"
                    : "bg-board-chip text-board-caution ring-1 ring-board-caution/40"
                }`}
              >
                {a.status === "over" ? (
                  <AlertOctagon className="size-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                )}
                {t("chipLabel", {
                  range: f.range(a.worstWindowStart, end),
                  used: f.duration(a.worst.usedMinutes),
                })}
              </Link>
            </li>
          );
        })}
      </ul>
    </header>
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
    <div className="mt-6 grid gap-3 border-t border-rule pt-4">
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
    <section aria-labelledby="week" className={quiet}>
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
      <ol className="divide-y divide-border">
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
                  <span className="block text-lg font-semibold tabular-nums">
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
