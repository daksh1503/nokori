"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { useToday, useUser } from "@/components/app-shell";
import { PixelIcon } from "@/components/pixel-icon";
import { useSheets, type ShiftChange } from "@/components/sheets";
import { SceneBox, useScene } from "@/components/town/scene";
import { ScreenHeader } from "@/components/town/screen-header";
import { useDoor } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { ErrorState, Loading } from "@/components/ui/states";
import type { DateString, Job, LimitSettings, OverStretch, VacationPeriod } from "@/lib/api";
import { announce } from "@/lib/announce";
import { addDays, startOfWeek } from "@/lib/dates";
import { decidingDays } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { roadPic } from "@/lib/pixel/day-house";
import { meadowPic } from "@/lib/pixel/map";
import { useQuery } from "@/lib/query";
import type { Freshness } from "@/lib/use-slow-refresh";

import { DayBox } from "./day-box";
import { askedStretch, firstWeek, holds, liveStretch, removedAfter, type Days } from "./days";
import { drawBareTown, drawDarkTown } from "./empty-town";
import { FixBox, useFix, type FixState } from "./fix-box";
import { GuideBoard, KeyButton, LETTERS_IN_BOX, LettersOrKey } from "./map-key";
import { MonthMap, MoreWeeks, type Look } from "./month-map";
import { OverviewBox } from "./overview-box";
import { openingBetween, type Opening, usePageMeasures } from "./scrolling";
import { useDays, type LoadedDays } from "./use-days";
import { useFocusNext } from "./use-focus-next";
import { SevenDaysBox, useSevenDays, WeekHouses } from "./week-houses";

/** Weeks on the map at first, and how many come with "Earlier weeks" and "Later weeks". */
const FIRST_WEEKS = 7;
const MORE_WEEKS = 4;

const asDate = (text: string | null): DateString | null =>
  text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) ? text : null;

type Mode = "month" | "week";
type Settings = { jobs: Job[]; vacations: VacationPeriod[]; limits: LimitSettings };

/** /calendar?date= opens a day, /calendar?fix=&to= the stretch over a limit with these days. */
export function CalendarPage() {
  const params = useSearchParams();
  return (
    <CalendarScreen
      key={params.toString()}
      askedDate={asDate(params.get("date"))}
      askedFix={asDate(params.get("fix"))}
      askedFixTo={asDate(params.get("to"))}
    />
  );
}

function CalendarScreen({
  askedDate,
  askedFix,
  askedFixTo,
}: {
  askedDate: DateString | null;
  askedFix: DateString | null;
  askedFixTo: DateString | null;
}) {
  const t = useTranslations("Calendar");
  // It ticks here, so that midnight brings another today and new questions.
  const now = useNow();
  const today = useToday();
  const [start, setStart] = useState(askedFix ?? askedDate ?? today);
  // Days the student asked to see besides the first weeks.
  const [wider, setWider] = useState<Partial<Days>>({});
  const monday = startOfWeek(start);
  const from = wider.from ?? monday;
  const to = wider.to ?? addDays(monday, FIRST_WEEKS * 7 - 1);
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const vacations = useQuery("vacations", (api) => api.listVacations());
  const limits = useQuery("limits", (api) => api.getLimits());
  // One week more before the first: a problem or the deciding days may begin there.
  const days = useDays({ from: addDays(from, -7), to }, today, [limits, vacations]);
  const [mode, setMode] = useState<Mode>("month");

  const settings: Settings | null =
    jobs.data && vacations.data && limits.data
      ? { jobs: jobs.data, vacations: vacations.data, limits: limits.data }
      : null;
  const error = days.error ?? jobs.error ?? vacations.error ?? limits.error;
  const retry = () => {
    for (const q of [jobs, vacations, limits]) if (q.error) q.refetch();
    days.retry();
  };
  const header = (
    <ScreenHeader title={t("title")}>
      <Segmented<Mode>
        label={t("view")}
        hideLabel
        value={mode}
        onChange={setMode}
        options={[
          { value: "month", label: <span className="whitespace-nowrap">{t("month")}</span> },
          { value: "week", label: <span className="whitespace-nowrap">{t("week")}</span> },
        ]}
      />
    </ScreenHeader>
  );
  if (!days.loaded || !settings) {
    return (
      <Waiting header={header} failed={!!error}>
        {error ? (
          <ErrorState error={error} onRetry={retry} />
        ) : (
          <Panel>
            <Loading />
          </Panel>
        )}
      </Waiting>
    );
  }
  return (
    <Town
      header={header}
      now={now}
      mode={mode}
      onMode={setMode}
      loaded={days.loaded}
      freshness={days.freshness}
      loading={days.loading}
      error={error}
      onRetry={retry}
      settings={settings}
      start={start}
      askedDate={askedDate}
      askedFix={askedFix}
      askedFixTo={askedFixTo}
      wider={wider}
      onWider={(more) => setWider((w) => ({ ...w, ...more }))}
      onToday={() => {
        setStart(today);
        setWider({});
      }}
    />
  );
}

/** The streets before their days are there. When they did not come, the lamps are off. */
function Waiting({
  header,
  failed,
  children,
}: {
  header: ReactNode;
  failed: boolean;
  children: ReactNode;
}) {
  const words = useRef<HTMLDivElement>(null);
  const scene = useScene((frame, grid) => {
    if (!failed) return drawBareTown(frame, grid);
    const box = words.current;
    drawDarkTown(frame, grid, box ? (box.offsetTop + box.offsetHeight) / grid.unit : 0);
  }, "map");
  useDoor(!!scene.stage, {});
  return (
    <SceneBox boxRef={scene.boxRef} canvasRef={scene.canvasRef} className="min-h-svh">
      <Head>{header}</Head>
      <div ref={words} className="p-2">
        <div className="mx-auto max-w-[34rem]">{children}</div>
      </div>
    </SceneBox>
  );
}

function Head({
  children,
  boxRef,
}: {
  children: ReactNode;
  boxRef?: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={boxRef}
      className="sticky top-0 z-20 border-b-4 border-line bg-background [--u:2px] group-data-flow/page:static [&_h1]:min-w-fit max-[369px]:[&_h1]:sr-only"
    >
      {children}
    </div>
  );
}

type TownProps = {
  header: ReactNode;
  now: Date;
  mode: Mode;
  onMode: (mode: Mode) => void;
  loaded: LoadedDays;
  /** Unless "known", the days in `loaded` come without hours. */
  freshness: Freshness;
  loading: boolean;
  /** Something did not load; what was there before is still shown. */
  error: unknown;
  onRetry: () => void;
  settings: Settings;
  start: DateString;
  askedDate: DateString | null;
  askedFix: DateString | null;
  askedFixTo: DateString | null;
  wider: Partial<Days>;
  onWider: (more: Partial<Days>) => void;
  onToday: () => void;
};

const NO_CHOICES: ReadonlySet<string> = new Set();

function Town(props: TownProps) {
  const { header, now, mode, onMode, loaded, loading, settings, start, wider, onWider } = props;
  const { error, onRetry, freshness } = props;
  const { jobs, vacations, limits } = settings;
  const { calendar, shifts, range } = loaded;
  const { days, over } = calendar;
  const f = useFormat();
  const today = useToday();
  const permit = useUser().permitStatus !== "none";
  const { lastChange } = useSheets();
  const dayOf = (date: DateString | null) => days.find((d) => d.date === date);

  const [selected, setSelected] = useState(props.askedFix ? null : props.askedDate);
  const [fix, setFix] = useState<FixState | null>(() => {
    const asked = props.askedFix;
    const s = asked ? askedStretch(over, asked, props.askedFixTo) : undefined;
    return s ? { days: { from: s.from, to: s.to }, removed: [], cameFrom: null } : null;
  });
  const [look, setLook] = useState<Look | null>(() => {
    const day = fix?.days ?? daysToSee(props.askedDate, dayOf(props.askedDate)?.left);
    return day ? { days: day, jump: true, hasWords: true } : null;
  });
  // The weeks the map begins with are decided once: they must not jump when a problem is solved.
  const askedLeft = props.askedDate === start ? dayOf(start)?.left : null;
  const [first, setFirst] = useState(() => ({
    start,
    week: firstWeek(start, over, askedLeft),
  }));
  if (first.start !== start) setFirst({ start, week: firstWeek(start, over, askedLeft) });

  const wantedFrom = wider.from ?? first.week;
  const shown = useShown(wantedFrom, range);
  // The weeks that were asked for and are not on the map.
  const missing =
    wantedFrom < shown.from ? "earlier" : wider.to && wider.to > shown.to ? "later" : null;
  const stretch = fix ? liveStretch(over, fix.days) : undefined;
  const answer = useFix(fix, stretch, shifts);
  const day = dayOf(selected);
  const frame = day?.left && permit ? decidingDays(day.left) : null;

  const [from, setFrom] = useState<DateString | null>(null);
  // While the hours are counted again nothing is known to be over: the days stay where they are.
  const worstFrom = over.find((s) => s.to >= today)?.worstFrom ?? today;
  const [firstFrom, setFirstFrom] = useState(worstFrom);
  if (freshness === "known" && worstFrom !== firstFrom) setFirstFrom(worstFrom);
  const weekFrom = from ?? selected ?? firstFrom;
  const seven = useSevenDays(weekFrom, today);
  /** One press asks again for everything on the screen that failed. */
  const retryAll = () => {
    seven.retry();
    onRetry();
  };

  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const boxHeight = usePageMeasures(box, head, side);
  const focusNext = useFocusNext(box);
  const opening = useCallback((): Opening => openingBetween(head.current, side.current), []);

  const select = (date: DateString | null) => {
    setSelected(date);
    setFix(null);
    const wish = daysToSee(date, dayOf(date)?.left);
    if (!wish) return;
    if (wish.from < shown.from) onWider({ from: startOfWeek(wish.from) });
    setLook({ days: wish, hasWords: true });
  };
  const startFix = (s: OverStretch) => {
    onMode("month");
    setSelected(null);
    setFix({ days: { from: s.from, to: s.to }, removed: [], cameFrom: selected });
    if (s.from < shown.from) onWider({ from: startOfWeek(s.from) });
    if (s.to > shown.to) onWider({ to: addDays(startOfWeek(s.to), 6) });
    setLook({ days: { from: s.from, to: s.to }, hasWords: true });
  };
  /** The next problem on the days that were just fixed; what was removed stays on the list. */
  const goOnFixing = (s: OverStretch) => {
    const next = { from: s.from, to: s.to };
    setFix((x) => x && { ...x, days: next });
    setLook({ days: next, hasWords: true });
  };
  /** Back to where Fix was opened: the box of a day, or the map as a whole. */
  const leaveFix = (left: FixState) => {
    const { days: fixed, cameFrom } = left;
    setFix(null);
    setSelected(cameFrom);
    focusNext(`[data-fix="${fixed.from}"]`, dayButton(cameFrom ?? fixed.from));
  };
  const closeDay = (date: DateString) => {
    select(null);
    focusNext(dayButton(date));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    // A sheet lies outside the page: its own Escape is not meant for the box below.
    const isHere = e.currentTarget.contains(e.target as Node);
    if (e.key !== "Escape" || e.defaultPrevented || !isHere || mode === "week") return;
    if (fix) leaveFix(fix);
    else if (selected) closeDay(selected);
  };
  const more = (way: "earlier" | "later") => {
    const weeks = MORE_WEEKS * 7;
    const next =
      way === "earlier"
        ? { from: addDays(shown.from, -weeks), to: addDays(shown.from, -1) }
        : { from: addDays(shown.to, 1), to: addDays(shown.to, weeks) };
    onWider(way === "earlier" ? { from: next.from } : { to: next.to });
    setLook({ days: next });
  };
  useNewChange(lastChange, (change) => {
    const { shift, kind } = change;
    setFix((x) => x && { ...x, removed: removedAfter(x.removed, change) });
    if (kind !== "removed" && mode === "month")
      // With Fix open its box says what the change did.
      setLook({ days: { from: shift.date, to: shift.date }, hasWords: fix !== null });
  });
  useSaidRange(f.range(shown.from, shown.to));

  const choices = useChoiceIds(fix, answer.choices);
  const visibleJobs = jobs.filter((j) => !j.archived || shifts.some((s) => s.jobId === j.id));
  const isWeek = mode === "week";
  return (
    <div
      ref={box}
      onKeyDown={onKeyDown}
      className="group/page relative isolate flex min-h-svh flex-col bg-background"
      style={{ "--head": "64px" } as CSSProperties}
    >
      <Head boxRef={head}>{header}</Head>
      <div
        className={isWeek ? "" : "min-[1000px]:grid min-[1000px]:grid-cols-[minmax(0,1fr)_26rem]"}
      >
        {isWeek ? (
          <WeekHouses
            from={weekFrom}
            seven={seven}
            jobs={jobs}
            permit={permit}
            today={today}
            now={now}
            onMove={setFrom}
            onSelect={(date) => {
              onMode("month");
              select(date);
            }}
          />
        ) : (
          <MonthMap
            {...{ shown, loaded, jobs, vacations, limits, permit, today, now, selected, frame }}
            hoursKnown={freshness === "known"}
            choices={choices}
            look={look}
            opening={opening}
            boxHeight={boxHeight}
            onSelect={select}
            onReach={(date) =>
              onWider(
                date < shown.from
                  ? { from: startOfWeek(date) }
                  : { to: addDays(startOfWeek(date), 6) },
              )
            }
            top={
              <>
                <MoreWeeks
                  way="earlier"
                  busy={loading && missing === "earlier"}
                  failed={!!error && missing === "earlier"}
                  onClick={() => more("earlier")}
                  onRetry={retryAll}
                />
                {error && missing === "earlier" ? null : (
                  <TodayKey shown={shown} today={today} start={start} onClick={props.onToday} />
                )}
              </>
            }
            bottom={
              <>
                <MoreWeeks
                  way="later"
                  busy={loading && missing === "later"}
                  failed={!!error && missing === "later"}
                  onClick={() => more("later")}
                  onRetry={retryAll}
                />
                {error && missing === "later" ? null : (
                  <TodayKey
                    shown={shown}
                    today={today}
                    start={start}
                    onClick={props.onToday}
                    always
                  />
                )}
              </>
            }
          />
        )}
        <Side boxRef={side} below={isWeek}>
          <Panel
            // CSS keeps messages at the top while this is here: they must not cover its keys.
            data-toasts-top={fix || (day && !isWeek) ? "" : undefined}
            className={`flex max-h-[calc(50svh-var(--head))] flex-col gap-2 overflow-y-auto overscroll-contain group-data-flow/page:max-h-none min-[1000px]:max-h-none min-[1000px]:shrink-0 ${
              isWeek ? "min-[1000px]:flex-row min-[1000px]:items-center min-[1000px]:gap-6" : ""
            }`}
          >
            {(error || freshness === "old") &&
            !missing &&
            !(isWeek && seven.freshness === "old") ? (
              <StaleNote onRetry={retryAll} />
            ) : null}
            {isWeek ? (
              <SevenDaysBox
                from={weekFrom}
                seven={{ ...seven, retry: retryAll }}
                today={today}
                permit={permit}
                limits={limits}
                vacations={vacations}
                jobs={jobs}
                onFix={startFix}
              />
            ) : fix ? (
              <FixBox
                key={fix.days.from}
                {...{ fix, stretch, over, answer, freshness, shifts, jobs, days, today, now }}
                hours={loaded.answer}
                onGoOn={goOnFixing}
                onClose={() => leaveFix(fix)}
              >
                <KeyButton jobs={visibleJobs} className="self-start min-[1000px]:hidden" />
              </FixBox>
            ) : day ? (
              <DayBox
                key={day.date}
                {...{ day, freshness, shifts, jobs, over, vacations, limits, permit, today, now }}
                onFix={startFix}
                onClose={() => closeDay(day.date)}
              >
                <KeyButton jobs={visibleJobs} className="self-start min-[1000px]:hidden" />
              </DayBox>
            ) : (
              <OverviewBox
                {...{ days, over, freshness, shifts, jobs, permit, today }}
                onFix={startFix}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <LettersOrKey jobs={visibleJobs} />
                  {visibleJobs.length > LETTERS_IN_BOX ? null : (
                    <KeyButton jobs={visibleJobs} className="min-[1000px]:hidden" />
                  )}
                </div>
              </OverviewBox>
            )}
          </Panel>
          {isWeek ? null : <GuideBoard jobs={visibleJobs} />}
        </Side>
      </div>
    </div>
  );
}

const dayButton = (date: DateString) => `[data-date="${date}"]`;

/** The selected day and the days that decide it. */
function daysToSee(
  date: DateString | null,
  left: Parameters<typeof decidingDays>[0] | null | undefined,
): Days | null {
  if (!date) return null;
  return left ? decidingDays(left) : { from: date, to: date };
}

/** Whole weeks that are wanted and loaded. The object stays the same while the dates do. */
function useShown(from: DateString, range: Days): Days {
  const [first, last] = [from < range.from ? range.from : from, range.to];
  const [shown, setShown] = useState<Days>({ from: first, to: last });
  if (shown.from === first && shown.to === last) return shown;
  const next = { from: first, to: last };
  setShown(next);
  return next;
}

/** Runs once for every change of a shift made on this visit. */
function useNewChange(lastChange: ShiftChange | null, run: (change: ShiftChange) => void) {
  const [seen, setSeen] = useState(lastChange);
  if (lastChange && lastChange !== seen) {
    setSeen(lastChange);
    run(lastChange);
  }
}

/** Says which weeks are on the map when that changes. */
function useSaidRange(range: string) {
  const t = useTranslations("Calendar");
  const said = useRef(range);
  useEffect(() => {
    if (said.current === range) return;
    said.current = range;
    announce(t("nowShown", { range }));
  }, [range, t]);
}

function useChoiceIds(
  fix: FixState | null,
  choices: ReturnType<typeof useFix>["choices"],
): ReadonlySet<string> {
  return fix && choices ? new Set(choices.map((c) => c.shiftId)) : NO_CHOICES;
}

/** Back to the week of today, when the map begins elsewhere or goes on for long. */
function TodayKey({
  shown,
  today,
  start,
  onClick,
  always = false,
}: {
  shown: Days;
  today: DateString;
  start: DateString;
  onClick: () => void;
  always?: boolean;
}) {
  const t = useTranslations("Calendar");
  const isFirst = start === today && holds({ from: shown.from, to: addDays(shown.from, 6) }, today);
  if (isFirst && !always) return null;
  return (
    <Button
      variant="secondary"
      onClick={() => {
        onClick();
        window.scrollTo({ top: 0 });
      }}
    >
      {t("today")}
    </Button>
  );
}

/**
 * On phones the text box is at the bottom of the window. On wide screens it stands
 * beside the map on a meadow or, with `below`, on the road before the seven houses.
 */
function Side({
  children,
  boxRef,
  below,
}: {
  children: ReactNode;
  boxRef: RefObject<HTMLDivElement | null>;
  below: boolean;
}) {
  const scene = useScene(({ g, stage }, { width, height }) => {
    const ground = below
      ? stage.layer(`road${width}x${height}`, () => roadPic(width, height))
      : stage.layer(`meadow${width}x${height}`, () => meadowPic(width, height));
    g.drawImage(ground, 0, 0);
  }, "map");
  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className={`sticky! bottom-0 z-10 overflow-clip! group-data-flow/page:relative! ${
        below ? "" : "min-[1000px]:relative!"
      }`}
    >
      {/* On phones messages stand on this edge, clear of the keys above the map. */}
      <div
        data-toasts-low=""
        className={`absolute inset-x-0 top-0 ${below ? "" : "min-[1000px]:hidden"}`}
      />
      <div
        ref={boxRef}
        className={`mx-auto flex w-full flex-col gap-2 [--u:2px] min-[1000px]:[--u:3px] ${
          below
            ? "max-w-[34rem] min-[1000px]:max-w-none min-[1000px]:p-2 min-[1000px]:pt-0"
            : "max-w-[34rem] min-[1000px]:sticky min-[1000px]:top-(--head) min-[1000px]:max-h-[calc(100svh-var(--head))] min-[1000px]:overflow-y-auto min-[1000px]:p-2"
        }`}
      >
        {children}
      </div>
    </SceneBox>
  );
}

/** A change could not be loaded: what is on the map may be old. */
function StaleNote({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("Calendar");
  const te = useTranslations("Errors");
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="min-w-0 flex-1 text-tight font-bold text-status-caution">{t("mayBeOld")}</p>
      <Button variant="secondary" onClick={onRetry}>
        <PixelIcon name="retry" />
        {te("retry")}
      </Button>
    </div>
  );
}
