"use client";

import { useState } from "react";

import type { ShiftFormValues } from "@/components/shift-form";
import type { Branch, Job, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { daysAhead } from "@/lib/facts";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";

import { openingDay, type Moment } from "./question";

/** How far back "the last shift" is looked for. */
const LOOK_BACK_DAYS = 56;

/** The newest shift that has begun, of one job or of any. */
export function lastShift(shifts: Shift[], now: Moment, jobId?: string): Shift | undefined {
  const at = now.date + now.time;
  return shifts
    .filter((s) => (!jobId || s.jobId === jobId) && s.date + s.start <= at)
    .sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))[0];
}

type Given = {
  given: ShiftFormValues;
  editing?: Shift;
  /** Values that came back from a failed save count as changed by hand. */
  isReturned: boolean;
  now: Moment;
};

/**
 * The values of the shift form. Only what the student changed is kept; the rest
 * follows from what was given and, for a new shift, from the last one: its job
 * and, for that job, its branch.
 */
export function useShiftForm({ given, editing, isReturned, now }: Given) {
  const [changed, setChanged] = useState<Partial<ShiftFormValues>>(isReturned ? given : {});
  const [openedAt] = useState(now);
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const past = daysAhead(addDays(now.date, 1 - LOOK_BACK_DAYS), LOOK_BACK_DAYS);
  const recent = useQuery(editing ? null : shiftsKey(past.from, past.to), (api) =>
    api.listShifts(past.from, past.to),
  );
  const shifts = recent.data ?? [];

  const active = (jobs.data ?? []).filter((j) => !j.archived || j.id === given.jobId);
  const usual = lastShift(shifts, openedAt)?.jobId;
  const jobId =
    changed.jobId ?? (given.jobId || active.find((j) => j.id === usual)?.id || active[0]?.id || "");

  const branches = useQuery(jobId ? `branches:${jobId}` : null, (api) => api.listBranches(jobId));
  const isGivenJob = jobId === given.jobId;
  const visible = (branches.data ?? []).filter(
    (b) => !b.archived || (isGivenJob && b.id === given.branchId),
  );
  const last = editing ? undefined : lastShift(shifts, openedAt, jobId);
  const branchId =
    changed.branchId ??
    (isGivenJob && (editing || given.branchId) ? given.branchId : usualBranch(visible, last));

  const values: ShiftFormValues = {
    ...given,
    date: openingDay(given.date, given.start, openedAt),
    ...changed,
    jobId,
    branchId,
  };
  const change = (patch: Partial<ShiftFormValues>) =>
    setChanged((c) => {
      if (!patch.jobId || patch.jobId === jobId) return { ...c, ...patch };
      // the branches of the old job do not belong to the new one
      const next = { ...c, ...patch };
      delete next.branchId;
      return next;
    });

  return {
    values,
    change,
    /** The branches of this job are not known yet. */
    isLoadingBranches: branches.loading,
    jobs: active as Job[],
    allJobs: jobs.data,
    branches: visible,
    /** Asks for the branches again; there only when they could not be loaded. */
    retryBranches: branches.error && !branches.data ? branches.refetch : undefined,
    last,
    isChanged: Object.keys(changed).length > 0,
    isLoading: jobs.loading || recent.loading,
    error: jobs.error,
    retry: jobs.refetch,
  };
}

export type ShiftForm = ReturnType<typeof useShiftForm>;

function usualBranch(branches: Branch[], last?: Shift): string {
  const known = branches.find((b) => b.id === last?.branchId);
  return known?.id ?? (branches.length === 1 ? branches[0]!.id : "");
}
