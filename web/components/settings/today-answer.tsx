"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

import { useUser } from "@/components/app-shell";
import { StandardHours } from "@/components/home/news";
import { StatusWord } from "@/components/status-word";
import { TownLink } from "@/components/town/town";
import { Slip } from "@/components/ui/panel";
import type { DashboardStatus, OverStretch, Status } from "@/lib/api";
import { fixPlace, leftKind, type LeftKind } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { useCache, useQuery } from "@/lib/query";
import { useWords } from "@/lib/words";

const statusOf: Record<LeftKind, Status> = { time: "ok", none: "caution", over: "over" };

/** Whether the numbers on the page are being asked for again after a change. */
function useIsReloading(key: string): boolean {
  const cache = useCache();
  return useSyncExternalStore(
    cache.subscribe,
    () => cache.snapshot(key)?.loading ?? false,
    () => false,
  );
}

/**
 * What today looks like with the settings as they are saved now. It stands under
 * every setting that changes the hours, and says so while it asks again. While
 * something is typed and not saved, `title` says that the answer is for the
 * saved setting.
 */
export function TodayAnswer({ title }: { title?: string }) {
  const t = useTranslations("Settings");
  const te = useTranslations("Errors");
  const status = useQuery("status", (api) => api.status());
  const reloading = useIsReloading("status");
  return (
    <Slip className="mt-2">
      <p className="text-tight font-bold">{title ?? t("todayTitle")}</p>
      <div role="status" className="flex flex-col gap-1">
        {reloading ? (
          <p>{t("todayChecking")}</p>
        ) : status.error ? (
          <p>{te("loadFailed")}</p>
        ) : status.data ? (
          <Answer status={status.data} />
        ) : null}
      </div>
    </Slip>
  );
}

function Answer({ status }: { status: DashboardStatus }) {
  const words = useWords();
  const t = useTranslations("Facts");
  const user = useUser();
  const { today, over } = status;
  const { binding } = today;
  const kind = leftKind(binding);
  if (user.permitStatus === "none")
    return <StatusWord status="caution">{t("noPermit")}</StatusWord>;
  const said =
    kind === "over" &&
    over[0]?.worstFrom === today.windowStart &&
    over[0]?.worstTo === today.windowEnd;
  return (
    <>
      {onUniversitysWord(status) && kind === "time" ? (
        <strong>{words.today(binding).en}</strong>
      ) : (
        <StatusWord status={statusOf[kind]}>{words.today(binding).en}</StatusWord>
      )}
      <Used status={status} />
      {kind === "over" ? null : <p>{words.buffer(binding, status.safetyBufferMinutes)}</p>}
      {over[0] ? <OverLine stretch={over[0]} said={said} /> : null}
    </>
  );
}

/**
 * Standard mode gives 7 days that mix class and vacation days the higher limit.
 * That is only allowed when the university counts the same way, so it is no
 * plain "yes".
 */
function onUniversitysWord({ mode, today, currentWindow }: DashboardStatus): boolean {
  if (mode !== "standard" || today.binding.rule !== "standard_total_cap") return false;
  return currentWindow.start !== today.windowStart || currentWindow.isCrossover;
}

/** The hours that decide today. Mixed days in Standard mode have two limits, said as on Home. */
function Used({ status }: { status: DashboardStatus }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const words = useWords();
  const { mode, today, currentWindow } = status;
  const hasTwoLimits = mode === "standard" && currentWindow.isCrossover;
  const saysBoth = hasTwoLimits && currentWindow.start === today.windowStart;
  return (
    <>
      {saysBoth ? null : <p>{words.used(today)}</p>}
      {hasTwoLimits ? <StandardHours mode={mode} window={currentWindow} /> : null}
      {onUniversitysWord(status) ? (
        <StatusWord status="caution">
          {t("standardWord", { cap: f.duration(today.binding.capMinutes) })}
        </StatusWord>
      ) : null}
    </>
  );
}

/**
 * A problem on later days is said here too: a wider limit or a new vacation may have made it.
 * `said`: it is the one today's answer is about, so only the way to it is missing.
 */
function OverLine({ stretch, said }: { stretch: OverStretch; said: boolean }) {
  const t = useTranslations("Settings");
  const words = useWords();
  return (
    <p className="flex flex-wrap items-center gap-x-3">
      {said ? null : (
        <StatusWord status="over">
          {t("overAt", { over: words.over(stretch), dates: words.overDates(stretch) })}
        </StatusWord>
      )}
      <TownLink
        href={fixPlace(stretch)}
        className="inline-flex min-h-11 items-center font-bold text-link underline"
      >
        {t("seeCalendar")}
      </TownLink>
    </p>
  );
}
