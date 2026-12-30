"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { useSheets } from "@/components/sheets";
import { StatusWord } from "@/components/status-word";
import { TownLink } from "@/components/town/town";
import { TownText } from "@/components/town/town-text";
import { Button, buttonClass } from "@/components/ui/button";
import { Counting } from "@/components/ui/states";
import { useQuery } from "@/lib/query";
import type { CalendarDay, Job, OverStretch, Shift } from "@/lib/api";
import { nextWithTime, noTimeRuns } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import type { Freshness } from "@/lib/use-slow-refresh";
import { useWords } from "@/lib/words";

/** What the map says as a whole: every stretch over a limit, and where no time is left. */
export function OverviewBox({
  days,
  over,
  freshness,
  shifts,
  jobs,
  permit,
  today,
  onFix,
  children,
}: {
  days: CalendarDay[];
  over: OverStretch[];
  freshness: Freshness;
  shifts: Shift[];
  jobs: Job[];
  permit: boolean;
  today: string;
  onFix: (s: OverStretch) => void;
  children: ReactNode;
}) {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const words = useWords();
  const sheets = useSheets();
  const coming = over.filter((s) => s.to >= today);
  const noTime = noTimeRuns(days);
  const problems = coming.map((s) => (
    <Trouble key={`${s.worst.rule}${s.from}`} stretch={s} days={days} today={today} onFix={onFix} />
  ));
  if (!permit) {
    return (
      <>
        {problems}
        <Notice title={tf("noPermit")} body={t("noPermitBody")}>
          <TownLink href="/settings#permit" className={buttonClass("primary")}>
            {t("setPermit")}
          </TownLink>
        </Notice>
        {children}
      </>
    );
  }
  if (!jobs.length) {
    return (
      <Notice title={t("noJobsTitle")} body={t("noJobsBody")}>
        <TownLink href="/settings#jobs" className={buttonClass("primary")}>
          {t("addJob")}
        </TownLink>
      </Notice>
    );
  }
  if (freshness !== "known") {
    return (
      <>
        {freshness === "counting" ? <Counting /> : null}
        {children}
      </>
    );
  }
  const last = days[days.length - 1];
  return (
    <>
      {problems}
      {!shifts.length ? (
        <Notice title={t("noShiftsTitle")} body={t("noShiftsBody")}>
          <Button onClick={() => sheets.openShift({ date: today })}>{t("addShift")}</Button>
        </Notice>
      ) : !coming.length && last ? (
        <div>
          <StatusWord status="ok" />
          <p className="text-tight">{t("clear", { date: f.date(last.date, "weekday") })}</p>
        </div>
      ) : null}
      {noTime.length ? (
        <p className="font-bold text-status-caution">{words.noTime(noTime)}</p>
      ) : null}
      <p className="text-tight text-soft [@media(max-height:700px)_and_(max-width:999px)]:hidden">
        {t("signs")} {tf("share")}
      </p>
      {children}
    </>
  );
}

/** False once the engine says that no coming shift is left to give up on these days. */
export function useCanFix(stretch: OverStretch | undefined): boolean {
  const key = stretch ? `calendar:fix:${stretch.from}:${stretch.to}` : null;
  const options = useQuery(key, (api) => api.fixOptions(stretch!.from, stretch!.to));
  return stretch !== undefined && options.data?.length !== 0;
}

/** One stretch over a limit and the way out: "Fix", or from when to work again. */
function Trouble({
  stretch,
  days,
  today,
  onFix,
}: {
  stretch: OverStretch;
  days: CalendarDay[];
  today: string;
  onFix: (s: OverStretch) => void;
}) {
  const t = useTranslations("Calendar");
  const words = useWords();
  const range = words.overDates(stretch);
  const isWorked = !useCanFix(stretch);
  return (
    <div>
      <div className="flex items-center gap-3">
        <h2 className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
          <TownText className="text-status-over">{words.over(stretch)}</TownText>
          <span className="font-bold">{range}</span>
        </h2>
        {isWorked ? null : (
          <Button
            variant="danger"
            aria-label={t("fixRange", { range })}
            data-fix={stretch.from}
            onClick={() => onFix(stretch)}
          >
            {t("fix")}
          </Button>
        )}
      </div>
      {isWorked ? (
        <p className="text-tight">
          {t("worked")} {words.again(nextWithTime(days, today))}
        </p>
      ) : null}
    </div>
  );
}

function Notice({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <h2 className="text-lead font-bold">{title}</h2>
      <p>{body}</p>
      {children}
    </div>
  );
}
