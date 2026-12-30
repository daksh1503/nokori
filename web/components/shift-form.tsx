"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { BreakCups } from "@/components/check/break-cups";
import { BranchField, JobField, Label } from "@/components/check/job-fields";
import { WhenFields, type WhenValues } from "@/components/check/when-fields";
import { useTimes } from "@/components/check-result";
import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Slip, SlipButton } from "@/components/ui/panel";
import type { Branch, DateString, Job, Shift } from "@/lib/api";
import { useFormat } from "@/lib/format";

export type ShiftFormValues = WhenValues & {
  jobId: string;
  branchId: string;
  note: string;
};

/**
 * What a shift is made of, as things on the notice board: a sheet of paper with
 * the day and two clocks, the break, the shops. The day comes first, because the
 * job is mostly the one of last time. On wide screens the board has two halves:
 * when, and then the break and the job.
 */
export function ShiftFields({
  values,
  editing,
  jobs,
  branches,
  retryBranches,
  last,
  today,
  onChange,
}: {
  values: ShiftFormValues;
  /** The shift that is being changed. */
  editing?: Shift;
  /** The jobs to choose from. */
  jobs: Job[];
  /** The branches of the chosen job. */
  branches: Branch[];
  /** Given when they could not be loaded. */
  retryBranches?: () => void;
  /** The last shift of the chosen job, to start from. */
  last?: Shift;
  today: DateString;
  onChange: (patch: Partial<ShiftFormValues>) => void;
}) {
  return (
    <div className="grid gap-2 pt-1 min-[1000px]:grid-cols-2 min-[1000px]:gap-x-8">
      <div className="flex min-w-0 flex-col gap-2">
        <Slip>
          <WhenFields values={values} today={today} without={editing?.id} onChange={onChange} />
        </Slip>
        {last ? <LastTime last={last} values={values} onChange={onChange} /> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <BreakCups
          value={values.breakMinutes}
          onChange={(breakMinutes) => onChange({ breakMinutes })}
        />
        <JobField jobs={jobs} value={values.jobId} onChange={(jobId) => onChange({ jobId })} />
        <BranchField
          branches={branches}
          onRetry={retryBranches}
          value={values.branchId}
          onChange={(branchId) => onChange({ branchId })}
        />
        <NoteField value={values.note} onChange={(note) => onChange({ note })} />
      </div>
    </div>
  );
}

/** The times, the break and the branch of the last shift of this job, one tap away. */
function LastTime({
  last,
  values,
  onChange,
}: {
  last: Shift;
  values: ShiftFormValues;
  onChange: (patch: Partial<ShiftFormValues>) => void;
}) {
  const t = useTranslations("Shift");
  const tc = useTranslations("Check");
  const f = useFormat();
  const times = useTimes();
  const breakMinutes = String(last.breakMinutes || "");
  const isSame =
    last.start === values.start && last.end === values.end && breakMinutes === values.breakMinutes;
  if (isSame) return null;
  return (
    <SlipButton
      icon="retry"
      onClick={() =>
        onChange({
          start: last.start,
          end: last.end,
          breakMinutes,
          branchId: last.branchId ?? "",
        })
      }
    >
      <span className="block font-bold">{t("last")}</span>
      <span className="block text-tight">
        {tc("overlapItem", { date: f.date(last.date, "weekday"), times: times(last) })}
      </span>
    </SlipButton>
  );
}

function NoteField({ value, onChange }: { value: string; onChange: (note: string) => void }) {
  const t = useTranslations("Shift");
  const [open, setOpen] = useState(value !== "");
  if (open)
    return (
      <TextField
        label={<Label>{t("note")}</Label>}
        value={value}
        maxLength={500}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  return (
    <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>
      <PixelIcon name="pencil" />
      {t("more")}
    </Button>
  );
}
