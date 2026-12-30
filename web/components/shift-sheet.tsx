"use client";

import { AlertTriangle, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import {
  CheckPending,
  CheckResult,
  ConflictReading,
  verdictOf,
  SpokenVerdict,
} from "@/components/check-result";
import { Planner, PlannerHeader, useMarks } from "@/components/sheets/planner";
import { ShiftFields, type ShiftFormValues } from "@/components/shift-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetFooter, SheetScroll } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/states";
import type { Shift, ShiftConflict, ShiftInput } from "@/lib/api";
import { isValidDate, isValidTime, spanMinutes } from "@/lib/dates";
import { useQuery } from "@/lib/query";
import { useLiveCheck } from "@/lib/use-live-check";

export type ShiftSheetState = {
  /** The shift being edited; absent when adding. */
  editing?: Shift;
  values: ShiftFormValues;
  /** Set when the server refused the last save. */
  serverError?: { message: string; conflicts?: ShiftConflict[] };
  /** Counts openings, so each one starts from its own values. */
  opening?: number;
};

export function toInput(v: ShiftFormValues): ShiftInput {
  return {
    jobId: v.jobId,
    branchId: v.branchId || null,
    date: v.date,
    start: v.start,
    end: v.end,
    breakMinutes: Number(v.breakMinutes) || 0,
    note: v.note.trim(),
  };
}

export function ShiftSheet({
  state,
  onClose,
  onSave,
  onDelete,
}: {
  state: ShiftSheetState | null;
  onClose: () => void;
  onSave: (values: ShiftFormValues, editing?: Shift) => void;
  onDelete: (shift: Shift) => void;
}) {
  const t = useTranslations("Shift");
  return (
    <Sheet
      bare
      open={state !== null}
      onOpenChange={(o) => !o && onClose()}
      title={state?.editing ? t("editTitle") : t("addTitle")}
      className="h-[94dvh] sm:h-[min(824px,calc(100dvh-32px))]"
    >
      {state ? (
        <ShiftSheetBody
          key={`${state.editing?.id ?? "new"} ${state.opening ?? 0}`}
          state={state}
          onSave={onSave}
          onDelete={onDelete}
          onCancel={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function ShiftSheetBody({
  state,
  onSave,
  onDelete,
  onCancel,
}: {
  state: ShiftSheetState;
  onSave: (values: ShiftFormValues, editing?: Shift) => void;
  onDelete: (shift: Shift) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("Shift");
  const tc = useTranslations("Common");
  const te = useTranslations("Errors");
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const [values, setValues] = useState<ShiftFormValues>(state.values);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [touched, setTouched] = useState(false);

  const jobId = values.jobId || jobs.data?.find((j) => !j.archived)?.id || "";
  const v = { ...values, jobId };

  const breakNum = Number(v.breakMinutes);
  const timed = isValidTime(v.start) && isValidTime(v.end);
  const errors: Partial<Record<keyof ShiftFormValues, string>> = {};
  if (!v.jobId) errors.jobId = t("needJob");
  if (!isValidDate(v.date)) errors.date = t("needDate");
  if (!isValidTime(v.start)) errors.start = t("invalidTime");
  if (!isValidTime(v.end)) errors.end = t("invalidTime");
  if (
    v.breakMinutes !== "" &&
    (!Number.isInteger(breakNum) ||
      breakNum < 0 ||
      (timed && breakNum >= spanMinutes(v.start, v.end)))
  )
    errors.breakMinutes = t("breakTooLong");

  const live = useLiveCheck(
    Object.keys(errors).length
      ? null
      : {
          date: v.date,
          start: v.start,
          end: v.end,
          breakMinutes: breakNum || 0,
          excludeShiftId: state.editing?.id,
        },
  );
  const marks = useMarks(live, v, breakNum || 0);
  const verdict = live.check ? verdictOf(live.check) : undefined;
  const conflicts = !touched && state.serverError?.conflicts;
  const refused = !!conflicts && conflicts.length > 0;
  const valid = Object.keys(errors).length === 0;
  const blocked = verdict === "overlap" || refused;
  // Over a limit, or not checked at all (no connection).
  const risky = verdict === "over" || !!live.error;
  /** Save was pressed before the check had answered. */
  const wanted = useRef(false);
  const change = (patch: Partial<ShiftFormValues>) => {
    wanted.current = false;
    setTouched(true);
    setValues((cur) => ({ ...cur, ...patch }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || blocked) return;
    if (live.loading) wanted.current = true;
    else onSave(v, state.editing);
  };
  // The warning comes before the save: an early press saves once the answer is
  // good, and stops at the warning when it isn't.
  useEffect(() => {
    if (!wanted.current || live.loading) return;
    wanted.current = false;
    if (valid && !blocked && !risky) onSave(v, state.editing);
  });

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <PlannerHeader start={v.start} />
      <SheetScroll>
        <Planner
          id="shift"
          when={v}
          errors={touched ? errors : {}}
          onChange={change}
          jobs={jobs.data ?? []}
          job={jobs.data?.find((j) => j.id === v.jobId)}
          except={state.editing?.id}
          marks={marks}
        />
        <SpokenVerdict
          check={refused ? undefined : live.check}
          waiting={live.loading || jobs.loading || !!live.error || refused}
        />
        {refused ? (
          <ConflictReading conflicts={conflicts} jobs={jobs.data} />
        ) : live.check && !live.error ? (
          <CheckResult
            check={live.check}
            jobs={jobs.data}
            compact
            onDate={(date) => change({ date })}
          />
        ) : (
          <CheckPending compact loading={live.loading || jobs.loading} error={live.error} />
        )}
        <div className="px-5 py-5 sm:px-7">
          {jobs.loading ? (
            <div role="status" className="grid gap-5">
              <span className="sr-only">{tc("loading")}</span>
              <Skeleton className="h-[72px]" />
              <Skeleton className="h-[74px]" />
              <Skeleton className="h-[74px]" />
            </div>
          ) : (
            <ShiftFields
              values={v}
              jobs={jobs.data ?? []}
              errors={{ jobId: errors.jobId, breakMinutes: errors.breakMinutes }}
              onChange={change}
            />
          )}
        </div>
      </SheetScroll>
      {state.serverError && !refused && !touched ? (
        <p
          role="alert"
          className="flex shrink-0 items-start gap-2.5 bg-over-soft px-5 py-3 text-sm font-medium sm:px-7"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-over" aria-hidden="true" />
          {te("saveFailed", { message: state.serverError.message })}
        </p>
      ) : null}
      <SheetFooter>
        {state.editing ? (
          <Button
            variant="danger"
            className="mr-auto"
            onBlur={() => setConfirmDelete(false)}
            onClick={() => (confirmDelete ? onDelete(state.editing!) : setConfirmDelete(true))}
          >
            <Trash2
              className={`size-4 ${confirmDelete ? "max-sm:hidden" : ""}`}
              aria-hidden="true"
            />
            {confirmDelete ? t("deleteConfirm") : t("delete")}
          </Button>
        ) : null}
        <Button variant="ghost" className={state.editing ? "max-sm:hidden" : ""} onClick={onCancel}>
          {tc("cancel")}
        </Button>
        <Button
          type="submit"
          // Still possible after the warning (SPEC §2.2), but never the inviting choice.
          variant={risky ? "danger" : undefined}
          disabled={!valid || blocked}
          className={state.editing ? "" : "max-sm:flex-1"}
        >
          {risky ? t("saveAnyway") : t("save")}
        </Button>
      </SheetFooter>
    </form>
  );
}
