"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  addTransitionType,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  ViewTransition,
} from "react";

import { PageBody, PageSky, useToday, useUser } from "@/components/app-shell";
import { DayDock, DayPanel } from "@/components/calendar/day";
import { FixBanner } from "@/components/calendar/fix-banner";
import { Legend } from "@/components/calendar/legend";
import { MonthGrid } from "@/components/calendar/month";
import type { CalendarData } from "@/components/calendar/shared";
import { PhoneDay, WeekGrid, WeekStrip } from "@/components/calendar/week";
import { buttonClass } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { ErrorState, Loading } from "@/components/ui/states";
import {
  daysOf,
  movePlace,
  rangeOf,
  segmentsByDay,
  type Move,
  type Place,
  type View,
} from "@/lib/calendar";
import { useClock } from "@/lib/clock";
import type { DashboardStatus, OutlookDay } from "@/lib/api";
import { addDays, addMonths, sameMonth, startOfWeek, isValidDate } from "@/lib/dates";
import { land, landOnPage } from "@/lib/focus";
import { useFormat } from "@/lib/format";
import { usePrefetch, useQuery } from "@/lib/query";
import { shiftsKey, statusKey } from "@/lib/shifts";

type Way = "time-next" | "time-prev" | "view";

/** Moving through time slides the way you go. */
const slide = {
  enter: { "time-next": "time-next", "time-prev": "time-prev", default: "none" },
  exit: { "time-next": "time-next", "time-prev": "time-prev", default: "none" },
  default: "none",
};
/** Month and week trade places like pages do. */
const swap = {
  enter: { view: "page", default: "none" },
  exit: { view: "page", default: "none" },
  default: "none",
};

/**
 * Every size in one place: the month (weekday row, six weeks, the day docked
 * under it on phones) and the week take exactly the same height, so nothing
 * below them ever moves.
 */
const frame =
  "[--head:1.75rem] [--row:3.5rem] [--gap:0.5rem] [--panel:8.25rem] max-[359px]:[--panel:10.25rem] sm:[--head:2.5rem] sm:[--row:5.5rem] sm:[--gap:1rem] lg:[--head:2.75rem] lg:[--row:clamp(6.125rem,calc((100dvh-19.5rem)/6),7.5rem)] lg:[--gap:0px] lg:[--panel:0px] [--grid:calc(var(--head)+6*var(--row))] [--frame:calc(var(--grid)+var(--gap)+var(--panel))]";

const dateParam = (v: string | null) => (v && isValidDate(v) ? v : null);

/**
 * The 7 days ending on a date, as the rules engine checked them. Warnings
 * reach a few days past the 4-week outlook, so those are looked at too.
 */
function windowEnding(status: DashboardStatus | undefined, end: string): OutlookDay | undefined {
  const known = status?.outlook.find((d) => d.date === end);
  if (known) return known;
  const alert = status?.alerts.find((a) => addDays(a.worstWindowStart, 6) === end);
  return (
    alert && {
      date: end,
      kind: "class",
      minutes: 0,
      windowStart: alert.worstWindowStart,
      window: alert.worst,
      binding: alert.worst,
    }
  );
}

export function CalendarPage() {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const today = useToday();
  const { minute } = useClock(useUser().timezone);
  const params = useSearchParams();

  const [place, setPlace] = useState<Place>(() => {
    const date = dateParam(params.get("date")) ?? today;
    return { view: params.get("view") === "week" ? "week" : "month", anchor: date, selected: date };
  });
  const { view, anchor, selected } = place;
  // The switch answers at once, a frame before the view behind it is ready.
  const [tab, setTab] = useState<View>(view);
  // After an arrow key the focus follows the selection, into a new month too.
  const body = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    if (!byKey.current) return;
    byKey.current = false;
    body.current?.querySelector<HTMLElement>(`[data-date="${selected}"]`)?.focus();
  }, [selected]);
  // On a short phone the docked day would hide the day it is about.
  useEffect(() => {
    if (view !== "month") return;
    body.current
      ?.querySelector(`[data-date="${selected}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [selected, view]);

  const go = (move: Move, way?: Way) => {
    const next = () => setPlace((p) => movePlace(p, move, today));
    if (!way) return next();
    startTransition(() => {
      addTransitionType(way);
      next();
    });
  };
  const page = (n: 1 | -1) => go({ type: "by", periods: n }, n > 0 ? "time-next" : "time-prev");
  const pick = (date: string) =>
    go(
      { type: "select", date },
      date === selected ? undefined : date > selected ? "time-next" : "time-prev",
    );

  // Both views read the month's grid, so changing view never waits for anything.
  const { from, to, shiftsFrom } = rangeOf(anchor);
  const cal = useQuery(`calendar:${from}:${to}`, (api) => api.calendar(from, to));
  const shifts = useQuery(shiftsKey(shiftsFrom, to), (api) => api.listShifts(shiftsFrom, to));
  const jobs = useQuery("jobs", (api) => api.listJobs());

  const prefetch = usePrefetch();
  const month = anchor.slice(0, 7);
  useEffect(() => {
    for (const n of [1, -1]) {
      const r = rangeOf(addMonths(`${month}-01`, n));
      prefetch(`calendar:${r.from}:${r.to}`, (api) => api.calendar(r.from, r.to));
      prefetch(shiftsKey(r.shiftsFrom, r.to), (api) => api.listShifts(r.shiftsFrom, r.to));
    }
  }, [month, prefetch]);

  // Opened from "Fix this week": that 7-day window stays outlined while it is
  // still over or in the buffer. Once the rules engine says it is back under
  // the limit (or the banner is closed) the outline goes and the banner
  // confirms the fix.
  const fixParam = dateParam(params.get("fix"));
  const status = useQuery(fixParam ? statusKey(today) : null, (api) => api.status());
  const [fixClosed, setFixClosed] = useState(false);
  const fixDay = fixClosed || !fixParam ? undefined : windowEnding(status.data, fixParam);
  const fixEnd = fixDay && fixDay.binding.status !== "ok" ? fixDay.date : null;
  const [wasOff, setWasOff] = useState(false);
  if (fixEnd && !wasOff) setWasOff(true);
  const showFix = !!fixParam && !fixClosed && (status.loading || !!fixDay);

  const closeFix = () => {
    setFixClosed(true);
    // The button goes with the banner: carry on from the chosen day.
    const day = body.current?.querySelector('button[data-date][tabindex="0"]');
    if (!land(day)) landOnPage();
  };

  const days = useMemo(() => daysOf({ view, anchor }), [view, anchor]);
  const ready = !!cal.data && !!shifts.data && !!jobs.data;
  const byDate = useMemo(() => new Map((cal.data ?? []).map((d) => [d.date, d])), [cal.data]);
  const segments = useMemo(
    () => segmentsByDay(ready ? (shifts.data ?? []) : [], [...days, selected]),
    [ready, shifts.data, days, selected],
  );
  const data: CalendarData = {
    byDate: ready ? byDate : undefined,
    segments,
    jobs: jobs.data ?? [],
    today,
    minute,
    fixStatus: fixDay?.binding.status,
    fixing: (d) => !!fixEnd && d <= fixEnd && d >= addDays(fixEnd, -6),
  };

  const error = cal.error ?? shifts.error ?? jobs.error;
  const title =
    view === "month"
      ? f.date(anchor, "monthYear")
      : days[6]!.slice(0, 4) === today.slice(0, 4) || days[0]!.slice(0, 4) !== days[6]!.slice(0, 4)
        ? f.rangeShort(days[0]!, days[6]!)
        : t("weekTitle", {
            range: f.rangeShort(days[0]!, days[6]!),
            year: days[6]!.slice(0, 4),
          });

  const showsToday = view === "month" ? sameMonth(today, anchor) : days.includes(today);
  const period = view === "month" ? month : startOfWeek(anchor);

  return (
    <>
      <PageSky>
        {/* Where you are in time is the title; the navigation already says Calendar. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-4 pt-2 pb-6 lg:pt-4 lg:pb-9">
          <h1
            aria-live="polite"
            className="min-w-0 text-4xl leading-none font-extrabold tracking-[-0.03em] whitespace-nowrap max-lg:w-full max-sm:whitespace-normal sm:text-5xl lg:flex-1"
          >
            <span className="sr-only">{t("titleFor")} </span>
            <ViewTransition key={title} {...slide}>
              <span className="inline-block">{title}</span>
            </ViewTransition>
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                go(
                  { type: "today", today },
                  showsToday ? undefined : today > anchor ? "time-next" : "time-prev",
                )
              }
              className={buttonClass("skyGhost", "md", "max-[359px]:px-2.5")}
            >
              {t("today")}
            </button>
            <button
              type="button"
              onClick={() => page(-1)}
              aria-label={t("previous")}
              className={buttonClass("skyGhost", "icon", "shrink-0")}
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => page(1)}
              aria-label={t("nextPeriod")}
              className={buttonClass("skyGhost", "icon", "shrink-0")}
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="max-lg:ml-auto lg:ml-3">
            <Segmented
              label={t("view")}
              hideLabel
              tone="sky"
              value={tab}
              onChange={(v) => {
                setTab(v);
                go({ type: "view", view: v }, "view");
              }}
              options={[
                { value: "month", label: t("month") },
                { value: "week", label: t("week") },
              ]}
            />
          </div>
        </div>
      </PageSky>
      <PageBody>
        <div ref={body} className={`max-sm:-mt-3 ${frame}`}>
          {showFix ? <FixBanner day={fixDay} fixed={wasOff} onClose={closeFix} /> : null}
          {error ? (
            <div className="mb-4">
              <ErrorState
                error={error}
                onRetry={() => {
                  cal.refetch();
                  shifts.refetch();
                  jobs.refetch();
                }}
              />
            </div>
          ) : null}
          {!ready && !error ? <Loading>{null}</Loading> : null}
          {error && !ready ? (
            <div className="h-(--frame)" />
          ) : (
            <ViewTransition key={view} {...swap}>
              <div>
                {view === "month" ? (
                  <div className="grid grid-cols-1 gap-(--gap) lg:grid-cols-[minmax(0,1fr)_288px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_336px] xl:gap-6">
                    <ViewTransition key={period} {...slide}>
                      <div className="min-w-0">
                        <MonthGrid
                          days={days}
                          anchor={anchor}
                          selected={selected}
                          onSelect={(date) => go({ type: "select", date })}
                          onStep={(date) => {
                            byKey.current = true;
                            go({ type: "select", date });
                          }}
                          onFlick={page}
                          data={data}
                          label={title}
                        />
                      </div>
                    </ViewTransition>
                    <DayPanel date={selected} data={data} className="hidden lg:flex" />
                    <DayDock date={selected} data={data} className="flex lg:hidden" />
                  </div>
                ) : (
                  <ViewTransition key={period} {...slide}>
                    <div>
                      <div className="hidden sm:block">
                        <WeekGrid days={days} data={data} />
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:hidden">
                        <WeekStrip
                          days={days}
                          selected={selected}
                          onSelect={pick}
                          onFlick={page}
                          data={data}
                        />
                        <ViewTransition key={selected} {...slide}>
                          <div>
                            <PhoneDay
                              date={selected}
                              onFlick={(n) => pick(addDays(selected, n))}
                              data={data}
                            />
                          </div>
                        </ViewTransition>
                      </div>
                    </div>
                  </ViewTransition>
                )}
              </div>
            </ViewTransition>
          )}
          {error && !ready ? null : (
            <Legend jobs={jobs.data ?? []} fixing={fixEnd ? fixDay?.binding.status : undefined} />
          )}
        </div>
      </PageBody>
    </>
  );
}
