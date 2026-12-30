"use client";

import { useTranslations } from "next-intl";
import { useId, useMemo, useState, type ReactNode } from "react";

import { BreakCups } from "@/components/check/break-cups";
import { NameTag, Shelf, shelfChoice, Tick } from "@/components/check/shelf";
import { WhenFields, type WhenValues } from "@/components/check/when-fields";
import { useTimes } from "@/components/check-result";
import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Sign, Slip, SlipButton } from "@/components/ui/panel";
import type { Branch, DateString, Job, Shift } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { shopPic } from "@/lib/pixel/shop";

export type ShiftFormValues = WhenValues & {
  jobId: string;
  branchId: string;
  note: string;
};

/**
 * What a shift is made of, as things on the notice board: a sheet of paper with
 * the day and two clocks, cups for the break, the shops. The day comes first,
 * because the job is mostly the one of last time.
 */
export function ShiftFields({
  values,
  editing,
  jobs,
  branches,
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
  /** The last shift of the chosen job, to start from. */
  last?: Shift;
  today: DateString;
  onChange: (patch: Partial<ShiftFormValues>) => void;
}) {
  const t = useTranslations("Shift");
  return (
    <div className="flex flex-col gap-2 pt-1">
      <Slip>
        <WhenFields values={values} today={today} without={editing?.id} onChange={onChange} />
      </Slip>
      <BreakCups
        value={values.breakMinutes}
        onChange={(breakMinutes) => onChange({ breakMinutes })}
      />
      {last ? <LastTime last={last} values={values} onChange={onChange} /> : null}
      <JobField jobs={jobs} value={values.jobId} onChange={(jobId) => onChange({ jobId })} />
      {branches.length > 1 ? (
        <SelectField
          label={<Label>{t("branch")}</Label>}
          value={values.branchId}
          onChange={(e) => onChange({ branchId: e.target.value })}
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
          <option value="">{t("noBranch")}</option>
        </SelectField>
      ) : null}
      <NoteField value={values.note} onChange={(note) => onChange({ note })} />
    </div>
  );
}

/** The name of a field: a small board on the cork. */
function Label({ children }: { children: ReactNode }) {
  return <Sign className="text-tight">{children}</Sign>;
}

/** Up to this many jobs stand on the shelves; more go into a list. */
const SHOPS = 6;

function JobField({
  jobs,
  value,
  onChange,
}: {
  jobs: Job[];
  value: string;
  onChange: (jobId: string) => void;
}) {
  const t = useTranslations("Shift");
  const name = useId();
  const label = (j: Job) => (j.archived ? t("jobArchived", { name: j.name }) : j.name);
  if (jobs.length > SHOPS)
    return (
      <SelectField
        label={<Label>{t("job")}</Label>}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {jobs.map((j) => (
          <option key={j.id} value={j.id}>
            {label(j)}
          </option>
        ))}
      </SelectField>
    );
  return (
    <fieldset className="min-w-0">
      <legend>
        <Label>{t("job")}</Label>
      </legend>
      <div className="grid grid-cols-1 min-[350px]:grid-cols-2">
        {jobs.map((j) => (
          <label
            key={j.id}
            className={`${shelfChoice} items-end gap-1 px-1 pt-1 pb-[calc(var(--u)*4)]`}
          >
            <Shelf className="bottom-0" />
            <input
              type="radio"
              name={name}
              value={j.id}
              checked={j.id === value}
              onChange={() => onChange(j.id)}
              className="sr-only"
            />
            <span className="relative shrink-0">
              <Shop job={j} />
              <Tick />
            </span>
            <NameTag className={`mb-2 ${jobs.length > 2 ? "text-label" : "text-tight"}`}>
              {label(j)}
            </NameTag>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Shop({ job }: { job: Job }) {
  const pic = useMemo(() => {
    const shop = shopPic({
      color: job.color,
      letter: job.name.trim().charAt(0).toUpperCase(),
      open: true,
      size: "tiny",
    });
    return () => shop;
  }, [job.color, job.name]);
  return <Sprite pic={pic} lit />;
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
