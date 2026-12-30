"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { JobName } from "@/components/job-name";
import { SlipButton } from "@/components/ui/panel";
import type { Job, Shift } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";

import { isPending } from "./days";

/** The times of a shift in full, with "the next day" when it runs past midnight. */
export function useShiftTimes() {
  const t = useTranslations("Calendar");
  return (s: Shift) =>
    t(s.endsNextDay ? "shiftTimesNextDay" : "shiftTimes", { start: s.start, end: s.end });
}

/** "Konbini · Shibuya store": the job and the branch of a shift. */
export function useJobAndBranch(shift: Shift, job: Job | undefined): string {
  const tc = useTranslations("Common");
  const branches = useQuery(shift.branchId ? `branches:${shift.jobId}` : null, (api) =>
    api.listBranches(shift.jobId),
  );
  const branch = branches.data?.find((b) => b.id === shift.branchId)?.name;
  const name = job?.name ?? "";
  return branch ? tc("join", { a: name, b: branch }) : name;
}

/** A shift as a slip to press: its job and branch, when it is, and what else there is to say. */
export function ShiftSlip({
  shift,
  job,
  when,
  children,
  onClick,
}: {
  shift: Shift;
  job: Job | undefined;
  when: string;
  children?: ReactNode;
  onClick: () => void;
}) {
  const f = useFormat();
  const name = useJobAndBranch(shift, job);
  const pending = isPending(shift);
  return (
    <SlipButton disabled={pending} onClick={onClick}>
      <span className="flex flex-wrap items-baseline gap-x-3">
        <JobName color={job?.color ?? ""} name={name} className="font-bold" />
        <span>{when}</span>
        {pending || !shift.workedMinutes ? null : (
          <span className="text-soft">{f.duration(shift.workedMinutes)}</span>
        )}
      </span>
      {children}
    </SlipButton>
  );
}
