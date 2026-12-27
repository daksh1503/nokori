"use client";

import { AlertTriangle, ArrowRight, Briefcase, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { PageBody, PageSky, useToday, useUser } from "@/components/app-shell";
import { DotDigits } from "@/components/dot-digits";
import { NextDays } from "@/components/home/next-days";
import { RollingWindow } from "@/components/home/rolling-window";
import { useIntro } from "@/components/scene";
import { statusBg } from "@/components/status-pill";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, ErrorState, Loading } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import type { DashboardStatus, HoursLeft, Job, Shift, Window } from "@/lib/api";
import { useClock } from "@/lib/clock";
import { addDays, daysBetween } from "@/lib/dates";
import { splitMinutes } from "@/lib/duration";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";
import { blankDays, blankOutlook, nextShift, PAST } from "@/lib/rolling";
import { shiftsKey, statusKey } from "@/lib/shifts";
import { glow } from "@/lib/track";

/**
 * Home (SPEC §9.2): on the sky, how much you can still work today (残り),
 * whether the next 4 weeks fit, the next shift, and the rolling window over
 * your real shifts. Below, the next 7 days hour by hour. Every hour figure
 * comes from the API (the rules engine).
 */
export function Dashboard() {
  const t = useTranslations("Dashboard");
  const user = useUser();
  const today = useToday();
  const clock = useClock(user.timezone);
  // Yesterday's figures are wrong today, so the day is part of the key.
  const status = useQuery(statusKey(today), (api) => api.status());
  const jobs = useQuery("jobs", (api) => api.listJobs());
  // One day earlier than the first column, for a night shift that runs into it.
  const from = addDays(today, -PAST - 1);
  const to = addDays(today, 27);
  const shifts = useQuery(shiftsKey(from, to), (api) => api.listShifts(from, to));
  const intro = useIntro();

  const error = status.error ?? jobs.error;
  if (error) {
    return (
      <>
        <PageSky>
          <h1 className="pt-2 pb-8 text-4xl font-extrabold tracking-[-0.03em]">{t("title")}</h1>
        </PageSky>
        <PageBody>
          <ErrorState
            error={error}
            onRetry={() => {
              status.refetch();
              jobs.refetch();
              shifts.refetch();
            }}
          />
        </PageBody>
      </>
    );
  }

  const s = status.data;
  const ready = !!s && !!jobs.data;
  const activeJobs = jobs.data?.filter((j) => !j.archived) ?? [];
  const hasVacation = !!s?.currentWindow.days.some((d) => d.kind === "vacation");
  // One tree for waiting and ready: the page has its final shape from the
  // first frame, and only the figures light up in it.
  const outlook = ready ? s.outlook : blankOutlook(today);
  return (
    <>
      <PageSky>
        {ready ? null : <Loading>{null}</Loading>}
        <div className="grid gap-x-16 gap-y-6 pt-1 pb-7 lg:grid-cols-2 lg:pt-3 lg:pb-9">
          <RoomToday now={ready ? s.today : undefined} intro={intro} />
          {ready ? (
            <Answer
              status={s}
              shifts={shifts.data}
              jobs={jobs.data ?? []}
              now={clock.now}
              today={today}
            />
          ) : (
            <AnswerPending />
          )}
        </div>
        <RollingWindow
          // A new day starts the window afresh.
          key={ready ? outlook[0]?.date : "pending"}
          pending={!ready}
          outlook={outlook}
          shifts={ready ? shifts.data : undefined}
          jobs={jobs.data ?? []}
          minute={clock.minute}
          intro={intro}
        />
        <div className="h-6 lg:h-8" />
      </PageSky>
      <PageBody>
        <div className="grid grid-cols-1 gap-8">
          {user.permitStatus === "none" ? (
            <p
              role="alert"
              className="flex gap-3 rounded-2xl bg-caution-soft p-4 text-sm font-medium"
            >
              <AlertTriangle className="size-5 shrink-0 text-caution" aria-hidden="true" />
              {t("noPermit")}
            </p>
          ) : null}
          {ready && activeJobs.length === 0 ? (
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
          {ready && s.mode === "standard" && hasVacation ? (
            <StandardBars window={s.currentWindow} />
          ) : null}
          {shifts.error && !shifts.data ? (
            <ErrorState error={shifts.error} onRetry={shifts.refetch} />
          ) : null}
          <NextDays
            pending={!ready || !shifts.data}
            days={ready ? s.next7 : blankDays(today)}
            shifts={shifts.data}
            jobs={jobs.data ?? []}
            minute={clock.minute}
          />
        </div>
      </PageBody>
    </>
  );
}

/**
 * While the answer is on its way: bars in the shape of a usual answer, so
 * nothing under them moves when it arrives. No words are shown or read out.
 */
function AnswerPending() {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const bar =
    "skeleton rounded-lg bg-white/12! text-transparent select-none [box-decoration-break:clone]";
  return (
    <div className={answerBox}>
      <h1 className="sr-only">{t("title")}</h1>
      <div aria-hidden="true">
        <p className={answerTitle}>
          <span className={bar}>{t("answerOver", { count: 1 })}</span>
        </p>
        <p className={answerSub}>
          <span className={bar}>
            {t("answerSubFix", {
              range: f.range("2027-01-04", "2027-01-10"),
              time: f.duration(60),
            })}
          </span>
        </p>
        <span className="skeleton mt-5 block h-12 rounded-2xl bg-white/12! sm:w-44" />
        <p className="mt-5 min-h-[59px] border-t border-white/15 pt-4">
          <span className="skeleton block h-10 w-1/2 rounded-lg bg-white/12!" />
        </p>
      </div>
    </div>
  );
}

const answerSub = "mt-3 max-w-xl text-pretty text-deck-muted max-sm:min-h-12";
/** Room for two lines each, so what is under them stays where it is. */
const answerBox = "min-w-0 lg:min-h-[244px]";
const answerTitle =
  "text-[2rem] leading-[1.04] font-extrabold tracking-[-0.03em] text-balance sm:text-[2.75rem] max-sm:min-h-[2.08em] lg:text-[2.25rem] min-[1400px]:text-[2.625rem]";

const roomInk = {
  ok: "text-deck-ok",
  caution: "text-deck-caution",
  over: "text-deck-over",
} as const;

/** 残り beside the LED digits. */
function Led({
  text,
  className,
  intro,
  dark,
}: {
  text: string;
  className: string;
  intro?: boolean;
  dark?: boolean;
}) {
  const tc = useTranslations("Common");
  return (
    <div className={`relative flex items-stretch gap-4 sm:gap-6 ${className}`}>
      {dark ? null : (
        <span className="pointer-events-none absolute -inset-x-8 -inset-y-20 -z-10 bg-[radial-gradient(closest-side,currentColor,transparent)] opacity-[0.17]" />
      )}
      <span
        lang="ja"
        className="self-center text-[2rem] leading-none font-bold tracking-[0.08em] text-white [writing-mode:vertical-rl] sm:text-[3.25rem]"
      >
        {tc("appNameJa")}
      </span>
      <DotDigits
        text={text}
        intro={intro}
        dark={dark}
        className="w-full max-w-[640px] min-w-0 flex-1"
      />
    </div>
  );
}

/**
 * How much more you can work today without breaking any limit (SPEC §2.2:
 * the smallest room across every limit today counts towards), in LED digits,
 * with the limit and the dates it comes from.
 */
function RoomToday({ now, intro }: { now?: HoursLeft; intro: boolean }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const label = (over: boolean) => (
    <p className="mb-3 text-lg font-semibold sm:mb-4">{over ? t("nowLabelOver") : t("nowLabel")}</p>
  );
  if (!now)
    return (
      <div className="min-w-0" aria-hidden="true">
        {label(false)}
        <Led text={t("flapTime", { h: "__", m: "__" })} dark className="text-white" />
        <p className="mt-4 text-sm sm:mt-5 sm:text-base">
          <span className="skeleton inline-block h-[0.9em] w-56 rounded-md bg-white/12! align-middle" />
          <span className="block sm:hidden">{"\u00a0"}</span>
        </p>
      </div>
    );
  const m = now.binding;
  const isOver = m.remainingMinutes < 0;
  const { h, m: mins } = splitMinutes(m.remainingMinutes);
  const where =
    m.rule === "vacation_daily_cap" && m.date
      ? t("nowDay", { date: f.date(m.date, "weekday") })
      : t("nowWindow", { range: f.rangeShort(now.windowStart, now.windowEnd) });
  const rule = f.meterRule(m);
  const time = f.duration(m.remainingMinutes);
  const ink = isOver ? roomInk.over : roomInk[m.status];
  return (
    <div className="min-w-0">
      <div aria-hidden="true">
        {label(isOver)}
        <Led
          text={t("flapTime", { h: String(h).padStart(2, "_"), m: String(mins).padStart(2, "0") })}
          intro={intro}
          className={ink}
        />
        <p className="mt-4 text-sm text-deck-muted sm:mt-5 sm:text-base">
          {rule}
          <span className="block sm:ml-5 sm:inline">{where}</span>
        </p>
      </div>
      <p className="sr-only">{t(isOver ? "nowChipOver" : "nowChip", { time, rule, where })}</p>
    </div>
  );
}

/** The answer for the next 4 weeks, what to do about it, and the next shift. */
function Answer({
  status,
  shifts,
  jobs,
  now,
  today,
}: {
  status: DashboardStatus;
  shifts?: Shift[];
  jobs: Job[];
  now: number;
  today: string;
}) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const over = status.alerts.filter((a) => a.status === "over").length;
  const tight = status.alerts.length - over;
  const busy = status.busiest;
  const alertRange = (start: string) => f.range(start, addDays(start, 6));

  let title: string;
  let sub: string;
  const firstAlert = status.alerts.find((a) => a.status === "over");
  const firstTight = status.alerts.find((a) => a.status === "caution");
  if (over > 0 && firstAlert) {
    title = t("answerOver", { count: over });
    const { worst } = firstAlert;
    const time = f.duration(worst.remainingMinutes);
    // A vacation day over its own limit isn't fixed by moving another day's shift.
    sub =
      worst.rule === "vacation_daily_cap" && worst.date
        ? t("answerSubFixDay", {
            date: f.date(worst.date, "weekday"),
            time,
            cap: f.duration(worst.capMinutes),
          })
        : t("answerSubFix", { range: alertRange(firstAlert.worstWindowStart), time });
  } else if (tight > 0 && firstTight) {
    const w = firstTight.worst;
    title = t("answerCaution", { count: tight });
    const where =
      w.rule === "vacation_daily_cap" && w.date
        ? f.date(w.date, "weekday")
        : f.range(firstTight.worstWindowStart, addDays(firstTight.worstWindowStart, 6));
    sub =
      w.remainingMinutes === 0
        ? t("answerSubAtLimit", { where, cap: f.duration(w.capMinutes) })
        : t("answerSubCaution", {
            where,
            time: f.duration(w.remainingMinutes),
            cap: f.duration(w.capMinutes),
          });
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
    <div className={answerBox}>
      <h1 className={answerTitle}>{title}</h1>
      <p className={answerSub}>{sub}</p>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {firstAlert ? (
          <Link
            href={{
              pathname: "/calendar",
              query: {
                date: firstAlert.worst.date ?? firstAlert.worstWindowStart,
                fix: addDays(firstAlert.worstWindowStart, 6),
              },
            }}
            className={buttonClass("sky", "lg", "max-sm:w-full")}
          >
            {t("fixButton", {
              range: firstAlert.worst.date
                ? f.date(firstAlert.worst.date, "short")
                : alertRange(firstAlert.worstWindowStart),
            })}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
        {/* On phones one button, so this row is always there and always one line. */}
        <Link
          href="/settings#limits"
          className={buttonClass("skyGhost", "lg", firstAlert ? "max-sm:hidden" : "max-sm:w-full")}
        >
          {status.mode === "standard" ? t("modeStandard") : t("modeSafe")}
        </Link>
      </div>
      <NextShift shifts={shifts} jobs={jobs} now={now} today={today} />
    </div>
  );
}

/** The next shift, in a row that is there from the start. */
function NextShift({
  shifts,
  jobs,
  now,
  today,
}: {
  shifts?: Shift[];
  jobs: Job[];
  now: number;
  today: string;
}) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const shift = shifts ? nextShift(shifts, now) : undefined;
  if (!shift)
    return (
      <p className="mt-5 flex min-h-[59px] items-center border-t border-white/15 pt-4 text-deck-muted">
        {shifts?.every((s) => s.startAt) ? t("nextShiftNone") : null}
      </p>
    );
  const job = jobs.find((j) => j.id === shift.jobId);
  const start = Date.parse(shift.startAt);
  const minutes = Math.ceil((start - now) / 60_000);
  const day =
    shift.date === today
      ? t("weekToday")
      : shift.date === addDays(today, 1)
        ? t("tomorrow")
        : f.date(shift.date, "weekday");
  return (
    <p className="mt-5 flex items-center gap-3 border-t border-white/15 pt-4">
      <span
        aria-hidden="true"
        className="h-10 w-1.5 shrink-0 rounded-full"
        style={{
          background: glow(job?.color),
          boxShadow: `0 0 14px ${glow(job?.color)}`,
        }}
      />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block truncate font-semibold">
          {t("nextShift", { job: job?.name ?? "" })}
        </span>
        <span className="block text-sm text-deck-muted tabular-nums">
          {t("nextShiftWhen", { day, start: shift.start, end: shift.end })}
        </span>
      </span>
      <span className="shrink-0 text-right font-semibold tabular-nums">
        {minutes <= 0
          ? t("nextShiftNow")
          : minutes < 1440
            ? t("nextShiftIn", { time: f.duration(minutes) })
            : t("nextShiftDays", { count: daysBetween(today, shift.date) })}
      </span>
    </p>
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
    <div className="grid gap-4 rounded-3xl bg-card p-5 sm:grid-cols-2 sm:gap-8 sm:p-6">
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
