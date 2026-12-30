"use client";

import { useTranslations } from "next-intl";

import { JobPicker } from "@/components/sheets/job-picker";
import { SelectField, TextField } from "@/components/ui/field";
import type { Job } from "@/lib/api";
import { useQuery } from "@/lib/query";

export type ShiftFormValues = {
  jobId: string;
  branchId: string;
  date: string;
  start: string;
  end: string;
  breakMinutes: string;
  note: string;
};

/** The job, branch, break and note of a shift. Its date and times are on the planner. */
export function ShiftFields({
  values,
  onChange,
  jobs,
  errors = {},
}: {
  values: ShiftFormValues;
  onChange: (patch: Partial<ShiftFormValues>) => void;
  jobs: Job[];
  errors?: Partial<Record<keyof ShiftFormValues, string>>;
}) {
  const t = useTranslations("Shift");
  const branches = useQuery(values.jobId ? `branches:${values.jobId}` : null, (api) =>
    api.listBranches(values.jobId),
  );
  const visibleBranches = (branches.data ?? []).filter(
    (b) => !b.archived || b.id === values.branchId,
  );

  return (
    <div className="grid gap-5">
      <JobPicker
        jobs={jobs.filter((j) => !j.archived || j.id === values.jobId)}
        value={values.jobId}
        error={errors.jobId}
        onChange={(jobId) => onChange({ jobId, branchId: "" })}
      />
      <div className="grid grid-cols-2 items-end gap-3">
        <SelectField
          id="shift-branch"
          label={t("branch")}
          value={values.branchId}
          disabled={!visibleBranches.length}
          onChange={(e) => onChange({ branchId: e.target.value })}
        >
          <option value="">{t("noBranch")}</option>
          {visibleBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </SelectField>
        <BreakField
          id="shift-break"
          value={values.breakMinutes}
          error={errors.breakMinutes}
          onChange={(breakMinutes) => onChange({ breakMinutes })}
        />
      </div>
      <TextField
        id="shift-note"
        label={t("note")}
        value={values.note}
        maxLength={500}
        onChange={(e) => onChange({ note: e.target.value })}
      />
    </div>
  );
}

export function BreakField({
  id,
  value,
  error,
  onChange,
}: {
  id: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("Shift");
  return (
    <TextField
      id={id}
      type="number"
      inputMode="numeric"
      min={0}
      max={600}
      step={5}
      placeholder="0"
      label={t("break")}
      value={value}
      error={error}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
