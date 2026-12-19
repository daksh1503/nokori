"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { CheckResult, OverlapList, verdictOf } from "@/components/check-result";
import { ShiftFields, type ShiftFormValues } from "@/components/shift-form";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Loading, Skeleton } from "@/components/ui/states";
import type { Shift, ShiftConflict, ShiftInput } from "@/lib/api";
import { isValidTime } from "@/lib/dates";
import { useQuery } from "@/lib/query";
import { useLiveCheck } from "@/lib/use-live-check";

export type ShiftSheetState = {
  /** The shift being edited; absent when adding. */
  editing?: Shift;
  values: ShiftFormValues;
  /** Set when the server refused the last save. */
  serverError?: { message: string; conflicts?: ShiftConflict[] };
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
      open={state !== null}
      onOpenChange={(o) => !o && onClose()}
      title={state?.editing ? t("editTitle") : t("addTitle")}
    >
      {state ? (
        <ShiftSheetBody
          key={state.editing?.id ?? "new"}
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
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const [values, setValues] = useState<ShiftFormValues>(() => ({
    ...state.values,
    jobId: state.values.jobId || "",
  }));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [touched, setTouched] = useState(false);

  const jobId = values.jobId || jobs.data?.find((j) => !j.archived)?.id || "";
  const v = { ...values, jobId };

  const breakNum = Number(v.breakMinutes);
  const errors: Partial<Record<keyof ShiftFormValues, string>> = {};
  if (!v.jobId) errors.jobId = t("needJob");
  if (!isValidTime(v.start)) errors.start = t("invalidTime");
  if (!isValidTime(v.end)) errors.end = t("invalidTime");
  if (v.breakMinutes !== "" && (!Number.isInteger(breakNum) || breakNum < 0))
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
  const verdict = live.check ? verdictOf(live.check) : undefined;
  const serverConflicts = !touched ? state.serverError?.conflicts : undefined;
  const blocked = verdict === "overlap" || !!serverConflicts?.length;
  const valid = Object.keys(errors).length === 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || blocked) return;
    onSave(v, state.editing);
  };

  if (jobs.loading) {
    return (
      <Loading>
        <div className="grid gap-4">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      </Loading>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <ShiftFields
        values={v}
        jobs={jobs.data ?? []}
        errors={touched ? errors : { ...errors, start: undefined, end: undefined }}
        onChange={(patch) => {
          setTouched(true);
          setValues((cur) => ({ ...cur, ...patch }));
        }}
      />

      {serverConflicts?.length ? (
        <div role="alert" className="rounded-2xl border border-over/30 bg-over-soft p-4">
          <p className="font-semibold text-over">{t("overlapTitle")}</p>
          <OverlapList overlaps={serverConflicts} jobs={jobs.data} />
          <p className="mt-2 text-sm">{t("overlapFix")}</p>
        </div>
      ) : state.serverError && !touched ? (
        <p role="alert" className="rounded-2xl bg-over-soft p-3 text-sm text-over">
          {state.serverError.message}
        </p>
      ) : null}

      {live.check && !serverConflicts?.length ? (
        <div>
          <CheckResult check={live.check} jobs={jobs.data} compact />
          {verdict === "overlap" ? <p className="mt-2 text-sm">{t("overlapFix")}</p> : null}
        </div>
      ) : live.loading ? (
        <Skeleton className="h-24" />
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {state.editing ? (
          <Button
            variant="danger"
            onClick={() => (confirmDelete ? onDelete(state.editing!) : setConfirmDelete(true))}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {confirmDelete ? t("deleteConfirm") : t("delete")}
          </Button>
        ) : null}
        <span className="flex-1" />
        <Button variant="ghost" onClick={onCancel}>
          {tc("cancel")}
        </Button>
        <Button type="submit" disabled={!valid || blocked}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
