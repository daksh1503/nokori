"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { useSheets } from "@/components/sheets";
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
import { decidingDays, isWorked, leftKind } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import type { Freshness } from "@/lib/use-slow-refresh";
import { useWords } from "@/lib/words";

import { holds, lateShiftsInto, shiftsOf } from "./days";
import { useCanFix } from "./overview-box";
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
  const past = date < today;
  const own = shiftsOf(shifts, date);
  const all = [...lateShiftsInto(shifts, date), ...own];
  const worked = all.length > 0 && all.every((s) => isWorked(s, now));
  const stretch = past ? undefined : stretchOn(over, day);
  const canFix = useCanFix(stretch);
  const crossesMidnight = all.some((s) => s.endsNextDay && s.end !== "00:00");
  const vacation = vacations.find((v) => holds({ from: v.startDate, to: v.endDate }, date));
  return (
    <>
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <TownText as="h2">{f.date(date, "weekday")}</TownText>
            {day.minutes ? (
              <span className="font-bold">
                {t(worked ? "workedTime" : "booked", { time: f.duration(day.minutes) })}
              </span>
            ) : null}
          </div>
          <div aria-live="polite">
            {freshness === "known" ? (
              <DayAnswer day={day} over={over} permit={permit} limits={limits} />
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

/** The stretch over a limit that a day lies in; the one of its own limit first. */
const stretchOn = (over: OverStretch[], day: CalendarDay): OverStretch | undefined => {
  const here = over.filter((s) => holds(s, day.date));
  return here.find((s) => s.worst.rule === day.left?.binding.rule) ?? here[0];
};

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
}: {
  day: CalendarDay;
  over: OverStretch[];
  permit: boolean;
  limits: LimitSettings;
}) {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const words = useWords();
  const stretch = stretchOn(over, day);
  const amount = (s: OverStretch) =>
    t("overRange", { what: words.over(s), range: words.overDates(s) });
  if (!permit) return <StatusWord status="caution">{tf("noPermit")}</StatusWord>;
  if (!day.left) {
    if (!stretch) return null;
    return <StatusWord status="over">{amount(stretch)}</StatusWord>;
  }
  const { binding } = day.left;
  const kind = leftKind(binding);
  const daily = binding.rule === "vacation_daily_cap";
  return (
    <>
      {kind === "time" ? (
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
      {daily ? null : <p className="text-tight text-soft">{t("frame")}</p>}
      {stretch && kind !== "over" ? (
        <p className="text-tight font-bold text-status-over">{amount(stretch)}</p>
      ) : null}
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
