"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { useSheets } from "@/components/sheets";
import { UniversityFirst } from "@/components/home/news";
import { StatusWord } from "@/components/status-word";
import { TownText } from "@/components/town/town-text";
import { Button } from "@/components/ui/button";
import { Counting } from "@/components/ui/states";
import type {
  CalendarDay,
  DateString,
  HoursLeft,
  Job,
  LimitMode,
  LimitSettings,
  OverStretch,
  Shift,
  VacationPeriod,
} from "@/lib/api";
import {
  areMixed,
  byDate,
  isStandardLimit,
  runsIntoNextDay,
  decidingDays,
  isWorked,
  leftKind,
} from "@/lib/facts";
import { useFormat } from "@/lib/format";
import type { Freshness } from "@/lib/use-slow-refresh";
import { useWords } from "@/lib/words";

import { holds, lateShiftsInto, shiftsOf } from "./days";
import { useCanFix } from "./overview-box";
import { focusOn } from "./scrolling";
import { ShiftSlip, useShiftTimes } from "./shift-slip";

/** The tapped day: its shifts, the time left on it, and the days that decide it. */
export function DayBox({
  day,
  freshness,
  shifts,
  jobs,
  over,
  vacations,
  limits,
  permit,
  today,
  now,
  onFix,
  onClose,
  children,
}: {
  day: CalendarDay;
  freshness: Freshness;
  shifts: Shift[];
  jobs: Job[];
  over: OverStretch[];
  vacations: VacationPeriod[];
  limits: LimitSettings;
  permit: boolean;
  today: DateString;
  now: Date;
  onFix: (s: OverStretch) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("Calendar");
  const tc = useTranslations("Common");
  const f = useFormat();
  const words = useWords();
  const sheets = useSheets();
  const times = useShiftTimes();
  const { date } = day;
  // As in Fix: the focus goes to what has opened, so that a screen reader reads it.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => focusOn(heading.current), []);
  const past = date < today;
  const own = shiftsOf(shifts, date);
  const all = [...lateShiftsInto(shifts, date), ...own];
  const worked = all.length > 0 && all.every((s) => isWorked(s, now));
  const stretch = past ? undefined : stretchOn(over, day);
  const canFix = useCanFix(stretch);
  const crossesMidnight = all.some((s) => runsIntoNextDay(s));
  const vacation = vacations.find((v) => holds({ from: v.startDate, to: v.endDate }, date));
  return (
    <>
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 ref={heading} tabIndex={-1} className="outline-none">
              <TownText>{f.date(date, "weekday")}</TownText>
            </h2>
            {day.minutes ? (
              <span className="font-bold">
                {t(worked ? "workedTime" : "booked", { time: f.duration(day.minutes) })}
              </span>
            ) : null}
          </div>
          <div aria-live="polite">
            {freshness === "known" ? (
              <DayAnswer {...{ day, over, permit, limits, vacations }} />
            ) : freshness === "counting" ? (
              <Counting />
            ) : null}
          </div>
        </div>
        <Button variant="secondary" size="icon" aria-label={tc("close")} onClick={onClose}>
          <PixelIcon name="close" />
        </Button>
      </div>
      {vacation ? <VacationWords vacation={vacation} limits={limits} mode={limits.mode} /> : null}
      {all.length ? (
        <ul className="flex flex-col gap-1">
          {all.map((s) => (
            <li key={s.id}>
              <ShiftSlip
                shift={s}
                job={jobs.find((j) => j.id === s.jobId)}
                when={
                  s.date === date
                    ? times(s)
                    : t("lateShift", { end: s.end, date: f.date(s.date, "weekday") })
                }
                onClick={() => sheets.openShift({ shift: s })}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("noShift")}</p>
      )}
      {day.minutes && crossesMidnight ? (
        <p className="text-tight text-soft">{t("untilMidnight")}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {stretch && canFix ? (
          <Button
            variant="danger"
            className="flex-1"
            aria-label={t("fixRange", { range: words.overDates(stretch) })}
            data-fix={stretch.from}
            onClick={() => onFix(stretch)}
          >
            {t("fix")}
          </Button>
        ) : null}
        {past || !permit ? null : (
          <Button
            variant={stretch ? "secondary" : "primary"}
            className="flex-1"
            onClick={() => sheets.openCheck({ date })}
          >
            {t("check")}
          </Button>
        )}
        <Button variant="secondary" className="flex-1" onClick={() => sheets.openShift({ date })}>
          {t(past ? "addPast" : "addShift")}
        </Button>
      </div>
      {children}
    </>
  );
}

/** The stretch over a limit that a day lies in; the one with the days that decide it first. */
const stretchOn = (over: OverStretch[], day: CalendarDay): OverStretch | undefined => {
  const here = stretchesOn(over, day);
  const { left } = day;
  return (left && here.find((s) => holdsAnswer(s, left))) ?? here[0];
};

/** Whether the time left on a day is decided by this very stretch. */
const holdsAnswer = (s: OverStretch, left: HoursLeft): boolean => {
  const { from, to } = decidingDays(left);
  return s.worst.rule === left.binding.rule && holds(s, from) && holds(s, to);
};

/** Everything over a limit that this day lies in, the first problem first. */
const stretchesOn = (over: OverStretch[], day: CalendarDay): OverStretch[] =>
  over.filter((s) => holds(s, day.date)).sort(byDate);

/** The time over the limit that decides this day, as a stretch for the shared words. */
const ownOver = (left: HoursLeft): OverStretch => {
  const { from, to } = decidingDays(left);
  return { from, to, worst: left.binding, worstFrom: from, worstTo: to };
};

/** Time left, no time left or over, and which days say so. A past day only says if it was over. */
function DayAnswer({
  day,
  over,
  permit,
  limits,
  vacations,
}: {
  day: CalendarDay;
  over: OverStretch[];
  permit: boolean;
  limits: LimitSettings;
  vacations: VacationPeriod[];
}) {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const words = useWords();
  const here = stretchesOn(over, day);
  const amount = (s: OverStretch) =>
    t("overRange", { what: words.over(s), range: words.overDates(s) });
  if (!permit) return <StatusWord status="caution">{tf("noPermit")}</StatusWord>;
  if (!day.left) {
    return here.map((s) => (
      <StatusWord key={s.worst.rule + s.from} status="over">
        {amount(s)}
      </StatusWord>
    ));
  }
  const { binding } = day.left;
  const kind = leftKind(binding);
  const daily = binding.rule === "vacation_daily_cap";
  // The answer above names the days that decide; the day can lie in another problem too.
  const { left } = day;
  const others = here.filter((s) => kind !== "over" || !holdsAnswer(s, left));
  const isRisky =
    isStandardLimit(limits.mode, binding) && areMixed(decidingDays(day.left), vacations);
  return (
    <>
      {kind === "time" && isRisky ? (
        <strong>{t("left", { time: words.timeLeft(binding) })}</strong>
      ) : kind === "time" ? (
        <StatusWord status="ok">{t("left", { time: words.timeLeft(binding) })}</StatusWord>
      ) : (
        <StatusWord status={kind === "over" ? "over" : "caution"}>
          {kind === "over" ? amount(ownOver(day.left)) : null}
        </StatusWord>
      )}
      <p className="text-tight">
        {words.used(day.left)} {daily ? null : `${tf("anySeven")} `}
        {binding.remainingMinutes > 0 && limits.safetyBufferMinutes > 0
          ? words.buffer(binding, limits.safetyBufferMinutes)
          : null}
      </p>
      {isRisky ? <UniversityFirst limit={binding} /> : null}
      {daily ? null : <p className="text-tight text-soft">{t("frame")}</p>}
      {others.map((s) => (
        <p key={s.worst.rule + s.from} className="text-tight font-bold text-status-over">
          {amount(s)}
        </p>
      ))}
    </>
  );
}

/** What a vacation changes, in the student's own limit mode. */
function VacationWords({
  vacation,
  limits,
  mode,
}: {
  vacation: VacationPeriod;
  limits: LimitSettings;
  mode: LimitMode;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const caps = {
    day: f.duration(limits.vacationDailyCapMinutes),
    window: f.duration(limits.vacationWindowCapMinutes),
    class: f.duration(limits.classWindowCapMinutes),
  };
  return (
    <p className="text-tight">
      {t("vacationDay", { ...caps, name: vacation.label || t("vacation") })}{" "}
      {t(mode === "safe" ? "vacationSafe" : "vacationStandard", caps)}
    </p>
  );
}
