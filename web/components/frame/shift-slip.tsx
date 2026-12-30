"use client";

import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef } from "react";

import { JobName } from "@/components/job-name";
import { StatusWord } from "@/components/status-word";
import { SlipButton } from "@/components/ui/panel";
import type { DateString, Job, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { hasStarted } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { canMove } from "@/lib/movement";
import { useQuery } from "@/lib/query";

/** Nobody hangs paper in one line: how many dots each slip is off, to the right and down. */
const HUNG = [
  [0, 0],
  [2, 1],
  [1, 0],
  [2, 0],
  [0, 1],
] as const;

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

/** One coming shift, pinned to the board. Pressing it opens the shift. */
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
  const f = useFormat();
  const slip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isNew || !slip.current) return;
    slip.current.scrollIntoView?.({ block: "nearest" });
    if (canMove()) pinUp(slip.current);
  }, [isNew]);
  const [right, down] = HUNG[place % HUNG.length]!;
  const date = f.date(shift.date, "weekday");
  const day =
    shift.date === today
      ? t("today", { date })
      : shift.date === addDays(today, 1)
        ? t("tomorrow", { date })
        : date;
  return (
    <div
      ref={slip}
      className="relative mr-[calc(var(--u)*2)]"
      style={{ translate: `calc(var(--u) * ${right}) calc(var(--u) * ${down})` }}
    >
      <SlipButton data-shift={shift.id} className="relative" onClick={onOpen}>
        {job ? (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 -top-[calc(var(--u)*2)] h-[calc(var(--u)*2)]"
            style={{ background: job.color }}
          />
        ) : null}
        <span className="flex flex-col pb-1">
          <span className="flex flex-wrap gap-x-2 text-lead font-bold">
            <span>{day}</span> <span>{t("times", { start: shift.start, end: shift.end })}</span>
          </span>{" "}
          <span className="flex flex-wrap items-center gap-x-2 text-tight">
            {job ? <JobName color={job.color} name={job.name} className="font-bold" /> : null}{" "}
            <BranchName shift={shift} />{" "}
            <Details shift={shift} isStarted={hasStarted(shift, now)} />
          </span>{" "}
          {isOver ? <StatusWord status="over" className="text-tight" /> : null}
        </span>
      </SlipButton>
      <Pin className="-top-[calc(var(--u)*2)] right-[18%]" />
    </div>
  );
}

/** A pin with a yellow head, in the cork or in a slip. */
export function Pin({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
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
