"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";

import { useSheets } from "@/components/sheets";
import { Button } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/states";
import type { DateString, FixOption, Job, OutlookDay, OverStretch, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { land } from "@/lib/focus";
import { useFormat } from "@/lib/format";
import { useLatest, useQuery } from "@/lib/query";
import { shiftsKey, statusKey } from "@/lib/shifts";

/** The API's longest calendar range. */
const LONGEST = 62;

export type FixView =
  /** Still over: the worst stretch in the days being fixed, with its exact dates. */
  | { over: OverStretch; day?: undefined }
  /** No longer over, or never was: the 7 days that were asked about. */
  | { over?: undefined; day: OutlookDay };

type Asked = { end: DateString; from: DateString; to: DateString; over: boolean };

const touches = (s: OverStretch, from: DateString, to: DateString) => s.from <= to && s.to >= from;

/**
 * Follows the 7 days ending on `end` while shifts change (SPEC §9.2). When
 * they are over a limit, the whole stretch around them is followed, so it is
 * only "fixed" once nothing in it is over. Every figure is the rules engine's.
 */
export function useFix(end: DateString | null) {
  const day = end ?? "2000-01-01";
  const status = useQuery(end ? statusKey(day) : null, (api) => api.status(day));
  const [from, to] = [addDays(day, -34), addDays(day, 27)];
  const cal = useQuery(end ? `calendar:${from}:${to}` : null, (api) => api.calendar(from, to));
  const [asked, setAsked] = useState<Asked>();
  const [wasOff, setWasOff] = useState<DateString>();

  const seven = status.data?.outlook[0];
  const known = !!end && !!seven && !!cal.data && !status.updating && !cal.updating;
  if (known) {
    const start = addDays(end, -6);
    const list = cal.data!.over;
    const stretch =
      seven.binding.status === "over"
        ? (list.find((s) => s.worstTo === end) ??
          list.find((s) => s.from <= start && s.to >= end) ??
          list.find((s) => touches(s, start, end)))
        : undefined;
    if (asked?.end !== end || (stretch && !asked.over))
      setAsked({ end, from: stretch?.from ?? start, to: stretch?.to ?? end, over: !!stretch });
  }

  const now = useMemo<FixView | undefined>(() => {
    if (!known || !seven || asked?.end !== end) return undefined;
    const worst = asked.over
      ? cal
          .data!.over.filter((s) => touches(s, asked.from, asked.to))
          .sort((a, b) => a.worst.remainingMinutes - b.worst.remainingMinutes)[0]
      : undefined;
    return worst ? { over: worst } : { day: seven };
  }, [known, seven, cal.data, asked, end]);
  // While figures are on their way the last ones stay, so it never says "Fixed" too early.
  const kept = useLatest(now);
  const view = end && asked?.end === end ? kept : undefined;
  if (end && view && wasOff !== end && (view.over || view.day.binding.status !== "ok"))
    setWasOff(end);

  return {
    view,
    loading: !!end && !view && !status.error && !cal.error,
    error: status.error ?? cal.error,
    retry: () => {
      status.refetch();
      cal.refetch();
    },
    /** These days needed fixing earlier in this visit. */
    wasOff: !!end && wasOff === end,
    /** The days to list shifts from. */
    range: asked && {
      from:
        asked.from > addDays(asked.to, 1 - LONGEST) ? asked.from : addDays(asked.to, 1 - LONGEST),
      to: asked.to,
    },
  };
}

/**
 * The shifts in a stretch that have not started, each with what removing it
 * alone would do. In date order and all alike: the student chooses.
 */
export function FixList({ from, to, jobs }: { from: DateString; to: DateString; jobs: Job[] }) {
  const t = useTranslations("Calendar");
  const sheets = useSheets();
  const options = useQuery(`calendar:fix:${from}:${to}`, (api) => api.fixOptions(from, to));
  // A night shift can start the evening before.
  const first = addDays(from, -1);
  const shifts = useQuery(shiftsKey(first, to), (api) => api.listShifts(first, to));
  const [asking, setAsking] = useState<string>();
  const [removing, setRemoving] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);

  const error = options.error ?? shifts.error;
  if (error)
    return (
      <div className="border-t border-rule pt-3">
        <ErrorState
          error={error}
          onRetry={() => {
            options.refetch();
            shifts.refetch();
          }}
        />
      </div>
    );
  const byId = new Map((shifts.data ?? []).map((s) => [s.id, s]));
  const rows = (options.data ?? [])
    .flatMap((option) => {
      const shift = byId.get(option.shiftId);
      return shift ? [{ option, shift }] : [];
    })
    .sort((a, b) => (a.shift.date + a.shift.start).localeCompare(b.shift.date + b.shift.start));
  const ready = !!options.data && !!shifts.data;

  const remove = async (shift: Shift) => {
    setAsking(undefined);
    setRemoving(true);
    land(title.current); // its row goes away
    await sheets.removeShift(shift);
    setRemoving(false);
  };

  return (
    <section aria-labelledby="fix-list" className="border-t border-rule pt-3">
      <h2 id="fix-list" ref={title} className="font-bold">
        {t("fixListTitle")}
      </h2>
      {ready && options.data!.length === 0 && !options.updating ? (
        <p className="mt-1 text-sm text-pretty text-muted">{t("fixNone")}</p>
      ) : (
        <>
          <p className="mt-0.5 text-sm text-pretty text-muted">{t("fixListBody")}</p>
          <ul className="mt-2 divide-y divide-rule">
            {ready ? (
              rows.map(({ option, shift }) => (
                <FixRow
                  key={shift.id}
                  shift={shift}
                  option={option}
                  job={jobs.find((j) => j.id === shift.jobId)}
                  // An old answer never stands beside a changed week.
                  checking={removing || options.updating}
                  asking={asking === shift.id}
                  onAsk={(ask) => setAsking(ask ? shift.id : undefined)}
                  onRemove={() => void remove(shift)}
                />
              ))
            ) : (
              <li className="py-3">
                <Skeleton className="h-11" />
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  );
}

function FixRow({
  shift,
  option,
  job,
  checking,
  asking,
  onAsk,
  onRemove,
}: {
  shift: Shift;
  option: FixOption;
  job?: Job;
  checking: boolean;
  asking: boolean;
  onAsk: (ask: boolean) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("Calendar");
  const tc = useTranslations("Common");
  const f = useFormat();
  const sheets = useSheets();
  const day = f.date(shift.date, "weekday");
  const time = tc("timeRange", { start: shift.start, end: shift.end });
  const name = t("fixShift", { date: day, time });
  const which = { job: job?.name ?? "", shift: name };
  const still = option.stillOver.map((s) =>
    t("fixStill", {
      over: f.duration(s.worst.remainingMinutes),
      range:
        s.worstFrom === s.worstTo
          ? f.date(s.worstFrom, "weekday")
          : f.rangeShort(s.worstFrom, s.worstTo),
    }),
  );
  return (
    <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-2.5 sm:gap-x-3">
      <span
        aria-hidden="true"
        className="h-10 w-1.5 shrink-0 rounded-full"
        style={{ background: job?.color ?? "var(--muted)" }}
      />
      <div className="min-w-0 flex-1 basis-36 sm:basis-48">
        <p className="leading-snug font-semibold tabular-nums">
          {t.rich("fixShiftRich", {
            date: day,
            time,
            whole: (words) => <span className="whitespace-nowrap">{words}</span>,
          })}{" "}
          <span className="font-normal text-muted">{job?.name}</span>
        </p>
        <p className="text-sm text-pretty">
          {checking ? (
            <span className="text-muted">{t("fixChecking")}</span>
          ) : option.clears ? (
            t("fixClears")
          ) : (
            still.join(" ")
          )}
        </p>
      </div>
      {asking ? (
        <div role="group" aria-label={t("fixAsk", which)} className="flex items-center gap-2">
          <span aria-hidden="true" className="text-sm font-medium">
            {t("fixAskShort")}
          </span>
          <Button variant="danger" autoFocus onClick={onRemove}>
            {t("fixYes")}
          </Button>
          <Button
            variant="ghost"
            onClick={(e) => {
              const row = e.currentTarget.closest("li");
              onAsk(false);
              requestAnimationFrame(() => land(row?.querySelector("[data-remove]")));
            }}
          >
            {t("fixKeep")}
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("fixEdit", which)}
            onClick={() => sheets.openShift({ shift })}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="secondary"
            data-remove=""
            aria-label={t("fixRemove", which)}
            onClick={() => onAsk(true)}
          >
            <Trash2 className="size-4 max-sm:hidden" aria-hidden="true" />
            {t("fixYes")}
          </Button>
        </div>
      )}
    </li>
  );
}
