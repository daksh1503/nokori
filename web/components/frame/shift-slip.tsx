"use client";

import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef } from "react";

import { isPending } from "@/components/calendar/days";
import { JobName } from "@/components/job-name";
import { StatusWord } from "@/components/status-word";
import { Sign, SlipButton } from "@/components/ui/panel";
import type { DateString, Job, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { hasStarted } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { canMove } from "@/lib/movement";
import { useQuery } from "@/lib/query";

/**
 * Nobody hangs paper in one line: how many dots each slip is off, to the right and
 * down, and where its pin is, as a share of its width.
 */
const HUNG = [
  { right: 0, down: 0, pin: "18%" },
  { right: 2, down: 1, pin: "62%" },
  { right: 1, down: 0, pin: "34%" },
  { right: 2, down: 0, pin: "22%" },
  { right: 0, down: 1, pin: "50%" },
  { right: 1, down: 1, pin: "72%" },
  { right: 2, down: 1, pin: "40%" },
] as const;

/** "Tue 5 Jan", and today and tomorrow by their names. */
function useDayName(date: DateString, today: DateString): string {
  const t = useTranslations("Board");
  const day = useFormat().date(date, "weekday");
  if (date === today) return t("today", { date: day });
  return date === addDays(today, 1) ? t("tomorrow", { date: day }) : day;
}

/** The sign over the slips of one day. Each slip says its day itself where it is not seen. */
export function DaySign({ date, today }: { date: DateString; today: DateString }) {
  const day = useDayName(date, today);
  return (
    <span aria-hidden="true" className="hidden sm:flex">
      <Sign className="text-tight">{day}</Sign>
    </span>
  );
}

/** Drops a slip on the board. */
export const pinUp = (slip: Element, delay = 0): void =>
  void slip.animate?.(
    [
      { transform: "translateY(-24px)", opacity: 0 },
      { transform: "translateY(3px)", opacity: 1 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 200, delay, easing: "steps(5)", fill: "backwards" },
  );

/** One coming shift, pinned to the board. Pressing it opens the shift, once it is saved. */
export function ShiftSlip({
  shift,
  job,
  today,
  isOver,
  isNew,
  now,
  place,
  onOpen,
}: {
  shift: Shift;
  job: Job | undefined;
  today: DateString;
  /** It lies on days over the limit; which days and by how much stands at the top of the board. */
  isOver: boolean;
  /** Added while the board is open: it is shown being pinned up. */
  isNew: boolean;
  now: Date;
  /** Its number on the board. */
  place: number;
  onOpen: () => void;
}) {
  const t = useTranslations("Board");
  const slip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isNew || !slip.current) return;
    slip.current.scrollIntoView?.({ block: "nearest" });
    if (canMove()) pinUp(slip.current);
  }, [isNew]);
  const { right, down, pin } = HUNG[place % HUNG.length]!;
  const day = useDayName(shift.date, today);
  return (
    <div
      ref={slip}
      data-slip=""
      className="relative mr-[calc(var(--u)*2)]"
      style={{ translate: `calc(var(--u) * ${right}) calc(var(--u) * ${down})` }}
    >
      <SlipButton
        data-shift={shift.id}
        className="relative"
        disabled={isPending(shift)}
        onClick={onOpen}
      >
        {job ? (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 -top-[calc(var(--u)*2)] h-[calc(var(--u)*2)]"
            style={{ background: job.color }}
          />
        ) : null}
        <span className="flex flex-col pb-1">
          <span className="flex flex-wrap gap-x-2 text-lead font-bold">
            <span className="sm:sr-only">{day}</span>{" "}
            <span className="whitespace-nowrap">
              {t("times", { start: shift.start, end: shift.end })}
            </span>
          </span>{" "}
          <span className="flex flex-wrap items-center gap-x-2 text-tight">
            {job ? <JobName color={job.color} name={job.name} className="font-bold" /> : null}{" "}
            <BranchName shift={shift} />{" "}
            <Details shift={shift} isStarted={hasStarted(shift, now)} />
          </span>{" "}
          {isOver ? <StatusWord status="over" className="text-tight" /> : null}
        </span>
      </SlipButton>
      <Pin className="-top-[calc(var(--u)*2)]" right={pin} />
    </div>
  );
}

/** A pin with a yellow head, in the cork or in a slip. */
export function Pin({ className = "", right }: { className?: string; right?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ right }}
      className={`pointer-events-none absolute size-[calc(var(--u)*5)] border-(length:--u) border-line bg-picked shadow-[inset_var(--u)_var(--u)_0_var(--key)] ${className}`}
    />
  );
}

/** Each fact stays in one piece when the line is full. */
function Details({ shift, isStarted }: { shift: Shift; isStarted: boolean }) {
  const t = useTranslations("Board");
  const f = useFormat();
  const facts = [
    // 0 only until the server has answered for a shift that was just saved
    shift.workedMinutes > 0 && t("work", { time: f.duration(shift.workedMinutes) }),
    shift.endsNextDay && t("endsNextDay"),
    isStarted && t("started"),
  ].filter((x) => x !== false);
  return facts.map((fact, i) => (
    <Fragment key={fact}>
      <span className="whitespace-nowrap text-soft">
        {i < facts.length - 1 ? `${fact},` : fact}
      </span>{" "}
    </Fragment>
  ));
}

function BranchName({ shift }: { shift: Shift }) {
  const branches = useQuery(shift.branchId ? `branches:${shift.jobId}` : null, (api) =>
    api.listBranches(shift.jobId),
  );
  const branch = branches.data?.find((b) => b.id === shift.branchId);
  return branch ? <span className="wrap-anywhere text-soft">{branch.name}</span> : null;
}
