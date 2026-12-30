"use client";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useId, useMemo, useState } from "react";

import { useToday, useUser } from "@/components/frame/user";
import { useSheets } from "@/components/sheets";
import { SceneBox } from "@/components/town/scene";
import { TownLink } from "@/components/town/town";
import { TownText } from "@/components/town/town-text";
import { Button, buttonClass } from "@/components/ui/button";
import { Panel, Plate } from "@/components/ui/panel";
import { ErrorState, Loading, StaleHours } from "@/components/ui/states";
import type { CalendarRange, DashboardStatus, HoursLeft, Job, Shift } from "@/lib/api";
import { comingShifts, daysAhead, leftKind, nextWithTime, noTimeRuns } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";
import { useNow } from "@/lib/use-now";
import { useFreshness } from "@/lib/use-slow-refresh";
import { shiftsKey } from "@/lib/shifts";
import { useTodaysStatus } from "@/lib/use-todays-status";
import { useWords } from "@/lib/words";

import {
  isLateToday,
  mainAction,
  needsUniversity,
  streetColors,
  type Trouble,
  troublesOf,
} from "./home-facts";
import type { HomeFacts } from "./home-play";
import { bentoFor } from "./home-scene";
import { LunchBox } from "./lunch";
import { boxFill, boxPlaces, energyFor } from "./lunch-box";
import {
  Ahead,
  BoxMeaning,
  FirstStep,
  NextShift,
  StandardHours,
  Troubles,
  UniversityFirst,
} from "./news";
import { Places } from "./places";
import { Switches } from "./switches";
import { useHomeStreet } from "./use-home-street";

const DAYS_AHEAD = 62;
/** The box while nothing is known yet; its lid is on. */
const CLOSED_BOX = { rice: 27, wrapped: 2 };
const NO_JOBS: Job[] = [];
const FIRST_GUESS = { wide: false, width: 130 };
const NO_TROUBLES: Trouble[] = [];

type HomeData = {
  status: DashboardStatus;
  calendar: CalendarRange;
  shifts: Shift[];
  jobs: Job[];
};

function useHomeData(today: string) {
  const { from, to } = daysAhead(today, DAYS_AHEAD);
  const { status, isOtherDay, askedAgain } = useTodaysStatus(today);
  const calendar = useQuery(`calendar:${from}:${to}`, (api) => api.calendar(from, to));
  const shifts = useQuery(shiftsKey(from, to), (api) => api.listShifts(from, to));
  const jobs = useQuery("jobs", (api) => api.listJobs());

  const all = [status, calendar, shifts, jobs];
  const freshness = useFreshness(all);
  const loaded = useMemo<HomeData | null>(
    () =>
      status.data && calendar.data && shifts.data && jobs.data
        ? {
            status: status.data,
            calendar: calendar.data,
            shifts: shifts.data,
            jobs: jobs.data,
          }
        : null,
    [status.data, calendar.data, shifts.data, jobs.data],
  );
  return {
    /** Null while nothing is known, and when what we have may be out of date. */
    data: freshness === "known" && !isOtherDay ? loaded : null,
    jobs: jobs.data ?? NO_JOBS,
    isStale: freshness === "old",
    /** The day it is, when the device keeps saying another one. */
    rightDay: isOtherDay && askedAgain && freshness !== "old" ? status.data?.date : undefined,
    isCounting: freshness === "counting" || (freshness === "known" && isOtherDay),
    error: all.find((q) => q.error)?.error,
    retry: () => all.filter((q) => q.error).forEach((q) => q.refetch()),
  };
}

/**
 * Home, the street (SPEC section 12.2, docs/DESIGN.md): how much more today, what
 * is wrong in the coming weeks, what to do about it, and the next shift. The
 * answers are HTML; the town behind them is a picture of the same facts.
 */
export function Home() {
  const t = useTranslations("Home");
  const user = useUser();
  const now = useNow();
  const today = useToday();
  const { data, jobs, isStale, isCounting, rightDay, error, retry } = useHomeData(today);
  const { lastChange } = useSheets();
  const [isAsking, setAsking] = useState(false);
  const panelId = useId();

  const hasPermit = user.permitStatus !== "none";
  const status = data?.status;
  const isOver = (data?.calendar.over.length ?? 0) > 0;
  const meter = status?.today.binding;
  const buffer = status?.safetyBufferMinutes ?? 0;
  const facts = useMemo<HomeFacts | null>(() => {
    if (!status) return null;
    const m = status.today.binding;
    const empty = { bufferLeftMinutes: -1, remainingMinutes: 0 };
    return {
      fill: boxFill(hasPermit ? m : empty, status.safetyBufferMinutes),
      energy: energyFor(m, hasPermit),
      isOver,
    };
  }, [status, hasPermit, isOver]);
  const places = meter ? boxPlaces(meter, buffer) : CLOSED_BOX;
  const colors = useMemo(
    () => streetColors(jobs, data?.shifts ?? null, now),
    [jobs, data?.shifts, now],
  );

  const home = useHomeStreet({
    facts,
    failed: isStale || (!data && !!error),
    counting: isCounting,
    places,
    colors,
    change: lastChange,
  });
  const { boxRef, canvasRef, skyRef, streetRef, lunchRef, panelRef, grid, street } = home;
  // The explanation is longer than the news: bring all of it into view.
  useEffect(() => {
    if (isAsking) panelRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isAsking, panelRef]);

  const closeMeaning = () => {
    setAsking(false);
    lunchRef.current?.focus({ preventScroll: true });
  };
  const onEscape = useEffectEvent(closeMeaning);
  useEffect(() => {
    if (!isAsking) return;
    const onKey = (e: KeyboardEvent) => {
      // a sheet over the street has its own Escape
      if (e.key === "Escape" && !document.querySelector("[data-sheet]")) onEscape();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isAsking]);

  const words = useWords();
  const again = data ? nextWithTime(data.calendar.days, today) : null;
  const next = data ? comingShifts(data.shifts, now)[0] : undefined;
  const hasJobs = jobs.some((j) => !j.archived);
  const troubles = data ? troublesOf(data.calendar.over, data.shifts, now) : NO_TROUBLES;
  const main = mainAction({
    isKnown: data !== null,
    hasPermit,
    hasJobs,
    canFix: troubles.some((trouble) => trouble.canFix),
    hasNextShift: next !== undefined,
  });
  const usedWords = !status
    ? null
    : hasPermit
      ? `${words.used(status.today)} ${words.buffer(status.today.binding, buffer)}`
      : t("boxNoPermit");

  return (
    <SceneBox boxRef={boxRef} canvasRef={canvasRef} className="flex min-h-full flex-1 flex-col">
      <Answer
        skyRef={skyRef}
        today={today}
        left={hasPermit ? (status?.today ?? null) : null}
        again={again}
        state={data ? "known" : isCounting ? "counting" : isStale || error ? "failed" : "loading"}
        rightDay={rightDay}
        hasPermit={hasPermit}
        isLate={isLateToday(now, user.timezone)}
        isBiggest={(grid?.wide ?? false) && !street.isLow}
      />
      <Places
        streetRef={streetRef}
        street={street}
        grid={grid}
        isMain={main === "check"}
        onVisit={home.visit}
        onBooth={home.enterBooth}
        onNearBooth={home.approachBooth}
      />
      <div className="flex flex-col gap-[calc(var(--u)*2)] px-[calc(var(--u)*1)] pt-[calc(var(--u)*5)] pb-[calc(var(--u)*2)] min-[1000px]:min-h-[calc(var(--u)*60)] min-[1000px]:flex-row min-[1000px]:items-start min-[1000px]:gap-[calc(var(--u)*8)] min-[1000px]:px-[calc(var(--u)*9)]">
        <LunchBox
          lunchRef={lunchRef}
          bento={bentoFor(places, grid ?? FIRST_GUESS)}
          used={usedWords}
          isOpen={isAsking}
          panelId={panelId}
          onToggle={() => setAsking((on) => !on)}
        />
        <div
          ref={panelRef}
          id={panelId}
          className="mx-auto w-full max-w-[34rem] min-[1000px]:mx-0 min-[1000px]:flex-1"
        >
          {data ? (
            <Panel aria-label={t("news")} className="flex flex-col gap-2">
              <Troubles
                troubles={troubles}
                today={data.status.today}
                again={again}
                isMain={main === "fix"}
              />
              {isAsking ? (
                <BoxMeaning
                  meter={data.status.today.binding}
                  bufferMinutes={buffer}
                  mode={data.status.mode}
                  hasPermit={hasPermit}
                  onClose={closeMeaning}
                />
              ) : (
                <News data={data} next={next} hasPermit={hasPermit} isJobMain={main === "job"} />
              )}
            </Panel>
          ) : isStale ? (
            <StaleHours onRetry={retry} />
          ) : error ? (
            <ErrorState error={error} onRetry={retry} />
          ) : (
            <Panel aria-label={t("news")}>
              <Loading />
            </Panel>
          )}
        </div>
      </div>
    </SceneBox>
  );
}

/** The one answer, in the sky, with the date, the Japanese, and when there is time again. */
function Answer({
  skyRef,
  today,
  left,
  again,
  state,
  rightDay,
  hasPermit,
  isLate,
  isBiggest,
}: {
  skyRef: React.Ref<HTMLDivElement>;
  today: string;
  left: HoursLeft | null;
  again: HoursLeft | null;
  state: "loading" | "counting" | "failed" | "known";
  rightDay: string | undefined;
  hasPermit: boolean;
  /** It is evening: what is left today is less than the limit allows. */
  isLate: boolean;
  /** The largest letters, where the window has room for them. */
  isBiggest: boolean;
}) {
  const t = useTranslations("Home");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const words = useWords();
  const unknown = {
    loading: t("title"),
    counting: rightDay ? t("wrongDate") : tf("counting"),
    failed: t("failed"),
  };
  const answer =
    state !== "known"
      ? { en: unknown[state], ja: "" }
      : left && hasPermit
        ? words.today(left.binding)
        : { en: tf("noPermit"), ja: tf("noPermitJa") };
  const nothingLeft = left !== null && leftKind(left.binding) !== "time";
  const knownNote = !hasPermit
    ? t("noPermitNote")
    : nothingLeft
      ? words.again(again)
      : isLate
        ? t("lateNote")
        : null;
  const wrongDateNote =
    state === "counting" && rightDay
      ? t("wrongDateNote", { date: f.date(rightDay, "weekday") })
      : null;
  const note = state === "known" ? knownNote : wrongDateNote;
  const hasNote = note !== null;
  return (
    <div className="flex-1 pt-[calc(var(--u)*2)] pr-[calc(var(--u)*2)] pl-[calc(var(--u)*3)] min-[1000px]:px-[calc(var(--u)*8)] min-[1000px]:pt-[calc(var(--u)*4)]">
      <div
        ref={skyRef}
        // without a note under it the heading itself must stay clear of the roofs
        className={`grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] items-start gap-1 ${hasNote ? "" : "max-[999px]:pb-[calc(var(--u)*5)]"}`}
      >
        <div className="flex min-w-0 flex-col items-start gap-1">
          <Plate className="-mr-13 flex flex-wrap gap-x-2 px-1 py-0 text-label font-bold max-[369px]:-mr-4 min-[600px]:mr-0 min-[1000px]:text-tight">
            <span>{f.date(today, "weekday")}</span>
            {answer.ja ? <span lang="ja">{answer.ja}</span> : null}
          </Plate>
          {/* one heading for all states, so that the focus and its place are kept */}
          <TownText
            as="h1"
            size={isBiggest ? "biggest" : "big"}
            className={`ml-(--u) text-balance text-ink rim ${state === "loading" ? "invisible" : ""}`}
          >
            {answer.en}
          </TownText>
        </div>
        <div className="min-[600px]:row-span-2">
          <Switches />
        </div>
        {hasNote ? (
          // on wide screens it may lie on the roofs; only the heading needs the open sky
          <div className="col-span-2 justify-self-start min-[600px]:col-span-1 min-[1000px]:h-0">
            <Plate
              className={
                nothingLeft || !hasPermit || wrongDateNote
                  ? "text-tight font-bold min-[1000px]:text-lead"
                  : "text-label min-[1000px]:text-tight"
              }
            >
              {note}
            </Plate>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** What stands in the text box when nobody asks about the lunch box. */
function News({
  data,
  next,
  hasPermit,
  isJobMain,
}: {
  data: HomeData;
  next: Shift | undefined;
  hasPermit: boolean;
  /** A job is what is missing most. */
  isJobMain: boolean;
}) {
  const t = useTranslations("Home");
  const { openShift } = useSheets();
  const { status, calendar, jobs } = data;
  const hasJobs = jobs.some((j) => !j.archived);
  const jobKey = buttonClass(isJobMain ? "primary" : "secondary");
  const booked = next ? (
    <NextShift shift={next} job={jobs.find((j) => j.id === next.jobId)} />
  ) : null;
  if (!hasPermit)
    return (
      <>
        <FirstStep title={t("noPermitTitle")} body={t("noPermitBody")}>
          <TownLink href="/settings#permit" className={buttonClass("primary")}>
            {t("noPermitAction")}
          </TownLink>
        </FirstStep>
        {booked}
      </>
    );
  if (jobs.length === 0)
    return (
      <FirstStep title={t("noJobsTitle")} body={t("noJobsBody")}>
        <TownLink href="/settings#jobs" className={jobKey}>
          {t("noJobsAction")}
        </TownLink>
      </FirstStep>
    );
  return (
    <>
      {needsUniversity(status) ? <UniversityFirst limit={status.today.binding} /> : null}
      {next || calendar.over.length > 0 || !hasJobs ? (
        <Ahead
          isClear={calendar.over.length === 0}
          noTime={noTimeRuns(calendar.days)}
          busiest={status.busiest}
        />
      ) : null}
      <StandardHours mode={status.mode} window={status.currentWindow} />
      {booked}
      {!hasJobs ? (
        <FirstStep title={t("archivedTitle")} body={t("archivedBody")}>
          <TownLink href="/settings#jobs" className={jobKey}>
            {t("archivedAction")}
          </TownLink>
        </FirstStep>
      ) : booked ? null : (
        <FirstStep title={t("noShiftsTitle")} body={t("noShiftsBody")}>
          <Button onClick={() => openShift()}>{t("noShiftsAction")}</Button>
        </FirstStep>
      )}
    </>
  );
}
