"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { troublesOf } from "@/components/home/home-facts";
import { TownLink } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import { Counting, ErrorState, Loading } from "@/components/ui/states";
import type { DateString, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { comingShifts, daysAhead, nextWithTime } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { canMove } from "@/lib/movement";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";
import { useFreshness } from "@/lib/use-slow-refresh";

import { isOver } from "./board-facts";
import { EmptyBoard } from "./empty-board";
import { OverNotes } from "./over-notes";
import { DaySign, pinUp, ShiftSlip } from "./shift-slip";

const DAYS_SHOWN = 62;
/** How far the board looks for shifts it does not show. */
const DAYS_BEYOND = 300;
const PINNED_ONE_BY_ONE = 8;
/** Nobody hangs a board by the ruler: how many dots each day hangs lower. */
const DAY_HANGS = [0, 4, 1, 6, 3, 0, 5] as const;

type Day = { date: DateString; shifts: { shift: Shift; place: number }[] };

/** The shifts, which come in order, by the day they start. */
function byDay(shifts: Shift[]): Day[] {
  const days: Day[] = [];
  shifts.forEach((shift, place) => {
    if (days.at(-1)?.date !== shift.date) days.push({ date: shift.date, shifts: [] });
    days.at(-1)!.shifts.push({ shift, place });
  });
  return days;
}

function useBoardFacts(today: DateString) {
  const { from, to } = daysAhead(today, DAYS_SHOWN);
  const beyond = { from: addDays(to, 1), to: addDays(to, DAYS_BEYOND) };
  const shifts = useQuery(shiftsKey(from, to), (api) => api.listShifts(from, to));
  const later = useQuery(shiftsKey(beyond.from, beyond.to), (api) =>
    api.listShifts(beyond.from, beyond.to),
  );
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const calendar = useQuery(`calendar:${from}:${to}`, (api) => api.calendar(from, to));
  return { shifts, later, jobs, calendar, to };
}

/**
 * What is over the limit, then the coming shifts, each as a slip of paper. With
 * more room than a phone has, the slips of one day hang under the sign of that day.
 */
export function ComingShifts({
  today,
  isAgain = false,
  added,
  onOpen,
}: {
  today: DateString;
  /** Open again after another sheet: nothing is pinned up anew. */
  isAgain?: boolean;
  added: Shift | null;
  onOpen: (shift: Shift) => void;
}) {
  const [now] = useState(() => new Date());
  const [addedBefore] = useState(added);
  const { shifts, later, jobs, calendar, to } = useBoardFacts(today);
  const coming = comingShifts(shifts.data ?? [], now);
  const freshness = useFreshness([shifts, calendar]);
  const ready = !shifts.loading && !jobs.loading && !calendar.loading;
  const list = useRef<HTMLUListElement>(null);
  usePinning(list, ready, isAgain);

  if (!ready)
    return (
      <Plate className="w-full">
        <Loading />
      </Plate>
    );
  const missing = shifts.error ? shifts : jobs.error ? jobs : null;
  if (missing) return <ErrorState error={missing.error} onRetry={missing.refetch} />;

  // Hours that may be out of date are not shown, neither as a problem nor as none.
  const { days = [], over = [] } = (freshness === "known" && calendar.data) || {};
  const known = [...coming, ...(later.data ?? [])];
  const firstLater = later.data?.find((s) => s.date > to)?.date ?? null;
  return (
    <>
      {freshness === "counting" ? (
        <Plate className="w-full">
          <Counting />
        </Plate>
      ) : (calendar.error || freshness === "old") && coming.length ? (
        <NotChecked onRetry={calendar.refetch} />
      ) : null}
      <OverNotes troubles={troublesOf(over, known, now)} again={nextWithTime(days, today)} />
      {coming.length ? (
        <ul
          ref={list}
          className="grid gap-y-3 pt-0.5 min-[1000px]:grid-cols-4 sm:gap-x-6 sm:gap-y-5 sm:max-md:grid-cols-2 md:max-[999px]:grid-cols-3"
        >
          {byDay(coming).map((day, i) => (
            <li
              key={day.date}
              className="flex min-w-0 flex-col gap-3 sm:gap-2.5 sm:pt-[calc(var(--u)*var(--hang))]"
              style={{ "--hang": DAY_HANGS[i % DAY_HANGS.length] } as CSSProperties}
            >
              <DaySign date={day.date} today={today} />
              {day.shifts.map(({ shift, place }) => (
                <ShiftSlip
                  key={shift.id}
                  shift={shift}
                  job={jobs.data?.find((j) => j.id === shift.jobId)}
                  today={today}
                  isOver={isOver(shift, over)}
                  isNew={added !== addedBefore && added?.id === shift.id}
                  now={now}
                  place={place}
                  onOpen={() => onOpen(shift)}
                />
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyBoard noJobs={!jobs.data?.some((j) => !j.archived)} until={firstLater ? to : null} />
      )}
      {coming.length || firstLater ? <Elsewhere to={to} firstLater={firstLater} /> : null}
    </>
  );
}

/** Without the calendar nobody knows whether these shifts stay under the limit. */
function NotChecked({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("Board");
  const te = useTranslations("Errors");
  return (
    <Plate role="alert" className="flex w-full flex-wrap items-center gap-x-3">
      <p className="flex-1 basis-48 font-bold">{t("notChecked")}</p>
      <Button variant="secondary" onClick={onRetry}>
        {te("retry")}
      </Button>
    </Plate>
  );
}

/** Where the shifts are that the board does not show. */
function Elsewhere({ to, firstLater }: { to: DateString; firstLater: DateString | null }) {
  const t = useTranslations("Board");
  const f = useFormat();
  return (
    <Plate className="flex w-full flex-wrap items-center gap-x-3">
      <p className="flex-1 basis-48">
        {firstLater ? t("more", { date: f.date(to, "short") }) : t("worked")}
      </p>
      <TownLink
        href={firstLater ? `/calendar?date=${firstLater}` : "/calendar"}
        className="btn btn-ghost px-0! text-link!"
      >
        {t("openCalendar")}
      </TownLink>
    </Plate>
  );
}

/** The slips are pinned up one after another. */
function usePinning(
  list: React.RefObject<HTMLUListElement | null>,
  ready: boolean,
  isAgain: boolean,
): void {
  const isDone = useRef(false);
  useEffect(() => {
    if (!ready || isDone.current || !list.current) return;
    isDone.current = true;
    if (isAgain || !canMove()) return;
    [...list.current.querySelectorAll("[data-slip]")]
      .slice(0, PINNED_ONE_BY_ONE)
      .forEach((slip, i) => pinUp(slip, i * 32));
  }, [list, ready, isAgain]);
}
