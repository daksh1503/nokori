"use client";

import { CheckCircle2, ChevronLeft, ChevronRight, Moon, Palmtree, Plus, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { PageHeader, useToday } from "@/components/app-shell";
import { useSheets } from "@/components/sheets";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { ErrorState, Loading, Skeleton } from "@/components/ui/states";
import type { DayStatus, Job, OutlookDay, Shift } from "@/lib/api";
import { addDays, addMonths, monthGrid, sameMonth, startOfWeek } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";

type View = "month" | "week";

const strip = "relative border-border before:absolute before:inset-x-0 before:top-0";

const dayRing: Record<DayStatus["status"], string> = {
  // A line-colour strip along the top of every day, like a train line's colour (SPEC §11),
  // so a week that is fixed turns teal instead of going blank.
  // Three shapes, not just three colours: thin solid while there is room,
  // dashed inside the buffer, thick solid over the limit.
  ok: `${strip} before:h-[3px] before:bg-accent`,
  caution: `${strip} before:h-1 before:bg-[repeating-linear-gradient(90deg,var(--caution-mark)_0_8px,transparent_8px_12px)]`,
  over: `${strip} before:h-[5px] before:bg-over`,
};

/** Outline for the days of the week being fixed. */
const fixRing = "outline-2 outline-offset-1 outline-accent";

export function CalendarPage() {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const today = useToday();
  const params = useSearchParams();
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") ?? "")
    ? params.get("date")!
    : today;
  const [view, setView] = useState<View>(params.get("view") === "week" ? "week" : "month");
  const [anchor, setAnchor] = useState(initialDate);
  const [selected, setSelected] = useState(initialDate);

  const days = useMemo(
    () =>
      view === "month"
        ? monthGrid(anchor)
        : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(anchor), i)),
    [view, anchor],
  );
  const from = days[0]!;
  const to = days[days.length - 1]!;
  const cal = useQuery(`calendar:${from}:${to}`, (api) =>
    api.calendar(from, to).then((r) => r.days),
  );
  const shifts = useQuery(shiftsKey(from, to), (api) => api.listShifts(from, to));
  const jobs = useQuery("jobs", (api) => api.listJobs());

  const move = (n: number) => {
    const next = view === "month" ? addMonths(anchor, n) : addDays(anchor, 7 * n);
    setAnchor(next);
    setSelected(
      view === "month" ? (sameMonth(today, next) ? today : next) : addDays(selected, 7 * n),
    );
  };
  const goToday = () => {
    setAnchor(today);
    setSelected(today);
  };

  const title = view === "month" ? f.date(anchor, "monthYear") : f.range(days[0]!, days[6]!);
  const byDate = new Map((cal.data ?? []).map((d) => [d.date, d]));
  const shiftsOn = (d: string) => (shifts.data ?? []).filter((s) => s.date === d);
  const error = cal.error ?? shifts.error ?? jobs.error;
  // Opened from "Fix this week": keep that 7-day window outlined while it is
  // still over or in the buffer. Once the rules engine says it is back under the
  // limit (or the banner is closed) the outline goes and the banner confirms the fix.
  const fixParam = /^\d{4}-\d{2}-\d{2}$/.test(params.get("fix") ?? "") ? params.get("fix")! : null;
  const status = useQuery(fixParam ? "status" : null, (api) => api.status());
  const [fixClosed, setFixClosed] = useState(false);
  const fixDay = fixClosed ? undefined : status.data?.outlook.find((d) => d.date === fixParam);
  const fixEnd = fixDay && fixDay.binding.status !== "ok" ? fixDay.date : null;
  const fixStart = fixEnd ? addDays(fixEnd, -6) : null;
  const fixing = (d: string) => !!fixStart && !!fixEnd && d >= fixStart && d <= fixEnd;

  return (
    <>
      <PageHeader
        title={t("title")}
        action={
          <Segmented
            label={t("view")}
            hideLabel
            value={view}
            onChange={setView}
            options={[
              { value: "month", label: t("month") },
              { value: "week", label: t("week") },
            ]}
          />
        }
      />
      {fixDay ? <FixBanner day={fixDay} onClose={() => setFixClosed(true)} /> : null}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xl font-bold" aria-live="polite">
          {title}
        </h2>
        <Button variant="secondary" onClick={goToday}>
          {t("today")}
        </Button>
        <Button variant="secondary" size="icon" onClick={() => move(-1)} aria-label={t("previous")}>
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          onClick={() => move(1)}
          aria-label={t("nextPeriod")}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </Button>
      </div>

      {error ? (
        <ErrorState
          error={error}
          onRetry={() => {
            cal.refetch();
            shifts.refetch();
            jobs.refetch();
          }}
        />
      ) : !cal.data || !shifts.data || !jobs.data ? (
        <Loading>
          <Skeleton className="rounded-3xl h-[480px]" />
        </Loading>
      ) : (
        <div
          className={`grid gap-5 ${view === "month" ? "xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}
        >
          <div className="min-w-0">
            {view === "month" ? (
              <MonthGrid
                days={days}
                anchor={anchor}
                today={today}
                selected={selected}
                onSelect={setSelected}
                byDate={byDate}
                fixing={fixing}
                shiftsOn={shiftsOn}
                jobs={jobs.data}
              />
            ) : (
              <WeekView
                days={days}
                today={today}
                byDate={byDate}
                fixing={fixing}
                shiftsOn={shiftsOn}
                jobs={jobs.data}
              />
            )}
            <Legend jobs={jobs.data} fixing={!!fixEnd} />
          </div>
          {view === "month" ? (
            <DayPanel
              date={selected}
              day={byDate.get(selected)}
              shifts={shiftsOn(selected)}
              jobs={jobs.data}
            />
          ) : null}
        </div>
      )}
    </>
  );
}

function weekdayNames(locale: string) {
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(2024, 0, 1 + i)),
    ),
  );
}

function MonthGrid({
  days,
  anchor,
  today,
  selected,
  onSelect,
  byDate,
  shiftsOn,
  jobs,
  fixing,
}: {
  days: string[];
  anchor: string;
  today: string;
  selected: string;
  onSelect: (d: string) => void;
  byDate: Map<string, DayStatus>;
  shiftsOn: (d: string) => Shift[];
  jobs: Job[];
  fixing: (d: string) => boolean;
}) {
  const ts = useTranslations("Status");
  const t = useTranslations("Calendar");
  const f = useFormat();
  const names = weekdayNames(f.locale);
  return (
    <Card className="p-2! sm:p-3!">
      <div className="grid grid-cols-7 pb-1" aria-hidden="true">
        {names.map((n) => (
          <div key={n} className="py-2 text-center text-xs font-semibold text-muted uppercase">
            {n}
          </div>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {days.map((d) => {
          const day = byDate.get(d);
          const list = shiftsOn(d);
          const inMonth = sameMonth(d, anchor);
          const minutes = day?.minutes ?? 0;
          return (
            <li key={d} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelect(d)}
                aria-pressed={selected === d}
                aria-current={d === today ? "date" : undefined}
                aria-label={
                  minutes
                    ? t("dayLabel", {
                        date: f.date(d, "long"),
                        time: f.duration(minutes),
                        status: ts(day?.status ?? "ok"),
                      })
                    : t("dayLabelEmpty", {
                        date: f.date(d, "long"),
                        status: ts(day?.status ?? "ok"),
                      })
                }
                className={`rounded-xl flex h-20 w-full flex-col items-stretch gap-0.5 overflow-hidden border p-1 text-left transition-colors sm:h-28 sm:p-1.5 ${
                  dayRing[day?.status ?? "ok"]
                } ${day?.kind === "vacation" ? "hatch bg-vacation" : "bg-card"} ${inMonth ? "" : "opacity-45"} ${fixing(d) ? fixRing : ""} hover:bg-surface aria-pressed:ring-3 aria-pressed:ring-accent/50`}
              >
                <span className="flex items-center justify-between gap-1">
                  <span
                    className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums sm:size-7 sm:text-sm ${
                      d === today ? "bg-foreground text-background" : ""
                    }`}
                  >
                    {Number(d.slice(8))}
                  </span>
                </span>
                <span className="flex min-h-0 flex-1 flex-col gap-0.5">
                  {list.slice(0, 2).map((s) => (
                    <ShiftChip key={s.id} shift={s} job={jobs.find((j) => j.id === s.jobId)} />
                  ))}
                  {list.length > 2 ? (
                    <span className="text-[10px] font-medium text-muted">
                      {t("moreShifts", { count: list.length - 2 })}
                    </span>
                  ) : null}
                </span>
                {minutes ? (
                  <span className="text-right text-[10px] font-semibold whitespace-nowrap text-muted tabular-nums sm:text-[11px]">
                    {f.duration(minutes)}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function ShiftChip({ shift, job }: { shift: Shift; job?: Job }) {
  return (
    <span
      className={`rounded-md flex min-w-0 items-center gap-1 px-1 py-px text-[10px] leading-tight font-medium sm:text-[11px] ${shift.id.startsWith("pending-") ? "opacity-60" : ""}`}
      style={{ background: `color-mix(in srgb, ${job?.color ?? "#888"} 18%, transparent)` }}
    >
      <span
        className="h-3 w-1 shrink-0 rounded-full"
        style={{ background: job?.color ?? "#888" }}
        aria-hidden="true"
      />
      <span className="hidden truncate tabular-nums sm:inline">{shift.start}</span>
      <span className="truncate sm:hidden">{job?.name.slice(0, 3)}</span>
    </span>
  );
}

function WeekView({
  days,
  today,
  byDate,
  shiftsOn,
  jobs,
  fixing,
}: {
  days: string[];
  today: string;
  byDate: Map<string, DayStatus>;
  shiftsOn: (d: string) => Shift[];
  jobs: Job[];
  fixing: (d: string) => boolean;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const sheets = useSheets();
  const total = days.reduce((sum, d) => sum + (byDate.get(d)?.minutes ?? 0), 0);
  return (
    <div>
      <p className="mb-3 text-sm font-medium text-muted">
        {t("weekTotal", { time: f.duration(total) })}
      </p>
      <ol className="grid gap-2 md:grid-cols-7">
        {days.map((d) => {
          const day = byDate.get(d);
          const list = shiftsOn(d);
          return (
            <li
              key={d}
              className={`rounded-2xl flex min-h-32 flex-col gap-2 overflow-hidden border p-3 ${dayRing[day?.status ?? "ok"]} ${fixing(d) ? fixRing : ""} ${
                day?.kind === "vacation" ? "hatch bg-vacation" : "bg-card"
              }`}
            >
              <div className="flex items-center justify-between gap-2 md:flex-col md:items-start">
                <h3 className="text-sm font-semibold">
                  <span
                    className={
                      d === today ? "rounded-full bg-accent px-2 py-0.5 text-accent-foreground" : ""
                    }
                  >
                    {f.date(d, "weekday")}
                  </span>
                </h3>
                <span className="text-xs font-semibold text-muted tabular-nums">
                  {day?.minutes ? t("dayTotal", { time: f.duration(day.minutes) }) : null}
                </span>
              </div>
              {list.map((s) => (
                <ShiftCard key={s.id} shift={s} job={jobs.find((j) => j.id === s.jobId)} />
              ))}
              <button
                type="button"
                onClick={() => sheets.openShift({ date: d })}
                className="rounded-xl mt-auto flex min-h-11 items-center justify-center gap-1 border border-dashed border-border text-sm font-medium text-muted hover:bg-surface hover:text-foreground"
                aria-label={`${t("addOnDay")}: ${f.date(d, "long")}`}
              >
                <Plus className="size-4" aria-hidden="true" />
                <span className="md:sr-only">{t("addOnDay")}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A shift as a tappable card (opens the editor). */
function ShiftCard({ shift, job }: { shift: Shift; job?: Job }) {
  const tc = useTranslations("Common");
  const ts = useTranslations("Shift");
  const f = useFormat();
  const sheets = useSheets();
  const branches = useQuery(shift.branchId ? `branches:${shift.jobId}` : null, (api) =>
    api.listBranches(shift.jobId),
  );
  const branch = branches.data?.find((b) => b.id === shift.branchId);
  const pending = shift.id.startsWith("pending-");
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => sheets.openShift({ shift })}
      className="rounded-xl shadow-sm flex w-full min-w-0 items-stretch gap-2.5 bg-card p-2.5 text-left ring-1 ring-border hover:ring-accent disabled:opacity-60"
    >
      <span
        className="w-1.5 shrink-0 rounded-full"
        style={{ background: job?.color }}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {job?.name}
          {branch ? <span className="font-normal text-muted">{` · ${branch.name}`}</span> : null}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted tabular-nums">
          {shift.endsNextDay ? <Moon className="size-3" aria-hidden="true" /> : null}
          {shift.endsNextDay
            ? tc("timeRangeNextDay", { start: shift.start, end: shift.end })
            : tc("timeRange", { start: shift.start, end: shift.end })}
        </span>
        {!pending && shift.workedMinutes ? (
          <span className="text-xs font-medium text-foreground">
            {ts("worked", { time: f.duration(shift.workedMinutes) })}
          </span>
        ) : null}
      </span>
    </button>
  );
}

function DayPanel({
  date,
  day,
  shifts,
  jobs,
}: {
  date: string;
  day?: DayStatus;
  shifts: Shift[];
  jobs: Job[];
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const sheets = useSheets();
  return (
    <Card aria-labelledby="day-panel" className="xl:sticky xl:top-6 xl:self-start">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="day-panel" className="text-lg font-semibold">
            {f.date(date, "long")}
          </h2>
          <p className="text-sm text-muted">
            {day?.minutes ? t("dayTotal", { time: f.duration(day.minutes) }) : t("noShiftsDay")}
          </p>
        </div>
        {day ? <StatusPill status={day.status} /> : null}
      </div>
      {day?.kind === "vacation" ? (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-vacation px-2.5 py-1 text-xs font-semibold text-vacation-ink">
          <Palmtree className="size-3.5" aria-hidden="true" />
          {t("vacationDay")}
        </p>
      ) : null}
      <div className="grid gap-2">
        {shifts.map((s) => (
          <ShiftCard key={s.id} shift={s} job={jobs.find((j) => j.id === s.jobId)} />
        ))}
      </div>
      <Button className="mt-4 w-full justify-center" onClick={() => sheets.openShift({ date })}>
        <Plus className="size-4" aria-hidden="true" />
        {t("addOnDay")}
      </Button>
    </Card>
  );
}

function Legend({ jobs, fixing }: { jobs: Job[]; fixing: boolean }) {
  const t = useTranslations("Calendar");
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
      {jobs
        .filter((j) => !j.archived)
        .map((j) => (
          <li key={j.id} className="flex items-center gap-2">
            <span
              className="size-3 rounded-full"
              style={{ background: j.color }}
              aria-hidden="true"
            />
            {j.name}
          </li>
        ))}
      <li className="flex items-center gap-2">
        <span className="hatch rounded size-4 bg-vacation" aria-hidden="true" />
        {t("legendVacation")}
      </li>
      <li className="flex items-center gap-2">
        <span className="h-1 w-5 rounded-full bg-accent" aria-hidden="true" />
        {t("legendOk")}
      </li>
      <li className="flex items-center gap-2">
        <span
          className="h-1.5 w-5 bg-[repeating-linear-gradient(90deg,var(--caution-mark)_0_6px,transparent_6px_9px)]"
          aria-hidden="true"
        />
        {t("legendCaution")}
      </li>
      <li className="flex items-center gap-2">
        <span className="h-1.5 w-5 rounded-full bg-over" aria-hidden="true" />
        {t("legendOver")}
      </li>
      {fixing ? (
        <li className="flex items-center gap-2">
          <span className="rounded size-4 outline-2 outline-accent" aria-hidden="true" />
          {t("legendFixing")}
        </li>
      ) : null}
    </ul>
  );
}

/**
 * Shown when the calendar was opened from "Fix this week": follows that
 * 7-day window as shifts change (numbers come from the status endpoint, i.e.
 * the rules engine) and confirms once it is back under the limit.
 */
function FixBanner({ day, onClose }: { day: OutlookDay; onClose: () => void }) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  // The binding meter is the tightest rule for that window.
  const m = day.binding;
  const range = f.range(day.windowStart, day.date);
  const values = {
    range,
    used: f.duration(m.usedMinutes),
    cap: f.duration(m.capMinutes),
    over: f.duration(-m.remainingMinutes),
    left: f.duration(m.remainingMinutes),
  };
  const tone =
    m.status === "over"
      ? "border-over/40 text-over"
      : m.status === "caution"
        ? "border-caution-mark/50 text-caution"
        : "border-accent/40 text-accent-strong";
  return (
    <div
      role="status"
      className={`rounded-2xl mb-5 flex items-center gap-3 border bg-card px-4 py-3 ${tone}`}
    >
      {m.status === "ok" ? <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" /> : null}
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">
          {m.status === "over"
            ? t("fixOverTitle", values)
            : m.status === "caution"
              ? t("fixCautionTitle", values)
              : t("fixDoneTitle", values)}
        </span>{" "}
        <span className="text-foreground">
          {m.status === "over"
            ? t("fixOverBody", values)
            : m.status === "caution"
              ? t("fixCautionBody", values)
              : t("fixDoneBody", values)}
        </span>
      </p>
      <Button
        variant="ghost"
        size="icon"
        onClick={onClose}
        aria-label={t("fixClose")}
        className="text-muted"
      >
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
