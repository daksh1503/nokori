"use client";

import { Moon } from "lucide-react";
import { useTranslations } from "next-intl";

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

export function endsNextDay(v: Pick<ShiftFormValues, "start" | "end">) {
  return !!v.start && !!v.end && v.end <= v.start;
}

/** The job, branch, date, times, break and note fields of a shift. */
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
  const activeJobs = jobs.filter((j) => !j.archived || j.id === values.jobId);
  const job = jobs.find((j) => j.id === values.jobId);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="relative">
          <SelectField
            id="shift-job"
            label={t("job")}
            value={values.jobId}
            error={errors.jobId}
            onChange={(e) => onChange({ jobId: e.target.value, branchId: "" })}
          >
            {activeJobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.archived ? t("jobArchived", { name: j.name }) : j.name}
              </option>
            ))}
          </SelectField>
          {job ? (
            <span
              className="pointer-events-none absolute top-0 right-0 mt-1 size-3 rounded-full ring-2 ring-card"
              style={{ background: job.color }}
              aria-hidden="true"
            />
          ) : null}
        </div>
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
      </div>
      <TextField
        id="shift-date"
        type="date"
        label={t("date")}
        value={values.date}
        required
        error={errors.date}
        onChange={(e) => onChange({ date: e.target.value })}
      />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          id="shift-start"
          type="time"
          label={t("start")}
          value={values.start}
          required
          error={errors.start}
          onChange={(e) => onChange({ start: e.target.value })}
        />
        <TextField
          id="shift-end"
          type="time"
          label={t("end")}
          value={values.end}
          required
          error={errors.end}
          onChange={(e) => onChange({ end: e.target.value })}
          hint={
            endsNextDay(values) ? (
              <span className="inline-flex items-center gap-1 font-medium text-vacation-ink">
                <Moon className="size-3.5" aria-hidden="true" />
                {t("endsNextDay")}
              </span>
            ) : undefined
          }
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextField
          id="shift-break"
          type="number"
          inputMode="numeric"
          min={0}
          max={600}
          step={5}
          label={t("break")}
          value={values.breakMinutes}
          error={errors.breakMinutes}
          onChange={(e) => onChange({ breakMinutes: e.target.value })}
        />
        <TextField
          id="shift-note"
          label={t("note")}
          value={values.note}
          maxLength={500}
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </div>
    </div>
  );
}
