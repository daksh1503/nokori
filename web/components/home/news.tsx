"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { JobName } from "@/components/job-name";
import { useSheets } from "@/components/sheets";
import { StatusWord } from "@/components/status-word";
import { TownLink } from "@/components/town/town";
import { TownText } from "@/components/town/town-text";
import { Button, buttonClass } from "@/components/ui/button";
import type { HoursLeft, Job, LimitMode, Meter, Shift, Window } from "@/lib/api";
import { fixPlace, type NoTime } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { useWords } from "@/lib/words";

import { busiestMeter, isTodaysAnswer, standardCaps, type Trouble } from "./home-facts";

/** Everything over a limit, each with its dates and the way to put it right. */
export function Troubles({
  troubles,
  today,
  again,
  isMain,
}: {
  troubles: Trouble[];
  today: HoursLeft;
  again: HoursLeft | null;
  /** The first "Fix" is the main action of the screen. */
  isMain: boolean;
}) {
  const t = useTranslations("Home");
  const f = useFormat();
  const words = useWords();
  if (troubles.length === 0) return null;
  const main = isMain ? troubles.find((trouble) => trouble.canFix) : undefined;
  return (
    <ul className="flex flex-col gap-2">
      {troubles.map((trouble) => {
        const { stretch, canFix } = trouble;
        const dates = words.overDates(stretch);
        const isDaily = stretch.worst.rule === "vacation_daily_cap";
        return (
          <li
            key={`${stretch.worst.rule}${stretch.from}`}
            className="flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              {isTodaysAnswer(stretch, today) ? (
                // the sky says how much; here are the days
                <TownText as="p" className="text-status-over">
                  {dates}
                </TownText>
              ) : (
                <p className="flex flex-wrap items-baseline gap-x-3">
                  {isDaily ? (
                    <strong className="text-lead text-status-over">{words.over(stretch)}</strong>
                  ) : (
                    <TownText className="text-status-over">{words.over(stretch)}</TownText>
                  )}
                  <strong className="text-lead">{dates}</strong>
                </p>
              )}
              {canFix ? null : (
                <p>
                  {again ? t("worked", { date: f.date(again.date, "weekday") }) : t("workedNoDay")}
                </p>
              )}
            </div>
            {canFix ? (
              <TownLink
                href={fixPlace(stretch)}
                aria-label={t("fixName", { range: dates })}
                className={buttonClass(
                  trouble === main ? "danger" : "secondary",
                  "md",
                  "shrink-0 px-4",
                )}
              >
                {t("fix")}
              </TownLink>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** The days without time left, as one plain range; or that nothing is wrong. */
export function Ahead({
  isClear,
  noTime,
  busiest,
}: {
  isClear: boolean;
  noTime: NoTime[];
  busiest: Window;
}) {
  const t = useTranslations("Home");
  const f = useFormat();
  const words = useWords();
  const limit = isClear ? busiestMeter(busiest) : null;
  return (
    <>
      {isClear ? <StatusWord status="ok">{t("clear")}</StatusWord> : null}
      {noTime.length ? (
        <p className="font-bold text-status-caution">{words.noTime(noTime)}</p>
      ) : null}
      {limit ? (
        <p>
          {t(limit.rule === "standard_class_day_cap" ? "busiestClassDays" : "busiest", {
            range: f.range(busiest.start, busiest.end),
            used: f.duration(limit.usedMinutes),
            cap: f.duration(limit.capMinutes),
          })}
        </p>
      ) : null}
    </>
  );
}

/** Standard mode with a vacation near: class days and all days have their own limits. */
export function StandardHours({ mode, window: w }: { mode: LimitMode; window: Window }) {
  const t = useTranslations("Home");
  const f = useFormat();
  const caps = mode === "standard" ? standardCaps(w) : null;
  if (!caps) return null;
  const amounts = (m: Meter) => ({
    used: f.duration(m.usedMinutes),
    cap: f.duration(m.capMinutes),
  });
  return (
    <p>
      {t("standardDays", { range: f.range(w.start, w.end) })}{" "}
      <span className="font-bold">{t("classDayHours", amounts(caps.classDays))}</span>{" "}
      <span className="font-bold">{t("totalHours", amounts(caps.total))}</span>
    </p>
  );
}

/** What Standard mode allows on mixed days holds only if the university counts the same way. */
export function UniversityFirst({ limit }: { limit: Pick<Meter, "rule" | "capMinutes"> }) {
  // the very sentence of My room: one fact is never said in two ways
  const t = useTranslations("Settings");
  const f = useFormat();
  return (
    <StatusWord status="caution">
      {limit.rule === "standard_class_day_cap"
        ? t("standardClassWord")
        : t("standardWord", { cap: f.duration(limit.capMinutes) })}
    </StatusWord>
  );
}

/** The next booked shift. It is never time to spare. */
export function NextShift({ shift, job }: { shift: Shift; job: Job | undefined }) {
  const t = useTranslations("Home");
  const tc = useTranslations("Common");
  const f = useFormat();
  const { openBoard } = useSheets();
  const times = { start: shift.start, end: shift.end };
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="flex min-w-0 flex-wrap items-center gap-x-2">
        <strong>{t("booked")}</strong>
        <span>
          {t("bookedAt", {
            date: f.date(shift.date, "weekday"),
            time: shift.endsNextDay ? tc("timeRangeNextDay", times) : tc("timeRange", times),
          })}
        </span>
        {job ? <JobName color={job.color} name={job.name} /> : null}
      </p>
      <Button variant="ghost" className="shrink-0" onClick={openBoard}>
        {t("allShifts")}
      </Button>
    </div>
  );
}

/** Something has to come first: a short heading, a sentence, and the way to it. */
export function FirstStep({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <div>
        <TownText as="h2">{title}</TownText>
        <p>{body}</p>
      </div>
      {children}
    </div>
  );
}

/** What the picture means, and what the law still allows. */
export function BoxMeaning({
  meter,
  bufferMinutes,
  mode,
  hasPermit,
  onClose,
}: {
  meter: Meter;
  bufferMinutes: number;
  mode: LimitMode;
  hasPermit: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Home");
  const f = useFormat();
  const words = useWords();
  return (
    <div className="flex flex-col items-start gap-2">
      <p>{t("meaning", { buffer: f.duration(bufferMinutes) })}</p>
      <p>
        <strong className="text-status-caution">{t("lawQuestion")}</strong>{" "}
        {hasPermit ? words.legal(meter) : t("lawNoPermit")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
        <TownLink href="/settings#limits" className={buttonClass("ghost")}>
          {mode === "standard" ? t("modeStandard") : t("modeSafe")}
        </TownLink>
      </div>
    </div>
  );
}
