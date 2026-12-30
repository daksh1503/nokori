"use client";

import { useTranslations } from "next-intl";
import { useId, useMemo, type ReactNode } from "react";

import { Sprite } from "@/components/town/sprite";
import { TownLink } from "@/components/town/town";
import { Button, buttonClass } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { Plate, Sign } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import type { Branch, Job } from "@/lib/api";
import { NEUTRAL_JOB } from "@/lib/pixel/px";
import { shopPic } from "@/lib/pixel/shop";
import { letterOf } from "@/lib/facts";

import { NameTag, Shelf, shelfChoice, tabStop, Tick } from "./shelf";

/* Which job a shift belongs to: asked by the shift form, and by the check after a "yes". */

/** The name of a field: a small board on the cork. */
export function Label({ children }: { children: ReactNode }) {
  return <Sign className="text-tight">{children}</Sign>;
}

/** Up to this many jobs stand on the shelves; more go into a list. */
const SHOPS = 6;

export function JobField({
  jobs,
  value,
  onChange,
  hideLabel = false,
}: {
  jobs: Job[];
  value: string;
  onChange: (jobId: string) => void;
  /** The question is written over it already. */
  hideLabel?: boolean;
}) {
  const t = useTranslations("Shift");
  const name = useId();
  const label = (j: Job) => (j.archived ? t("jobArchived", { name: j.name }) : j.name);
  const hasPicked = jobs.some((j) => j.id === value);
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
      <legend className={hideLabel ? "sr-only" : ""}>
        <Label>{t("job")}</Label>
      </legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(9.5rem,40%)),1fr))]">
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
              tabIndex={tabStop(j.id === value, hasPicked)}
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
      letter: letterOf(job.name),
      open: true,
      size: "tiny",
    });
    return () => shop;
  }, [job.color, job.name]);
  return <Sprite pic={pic} lit />;
}

/** The branch, when the job has several. When they did not load it says so: nobody else would. */
export function BranchField({
  branches,
  value,
  onChange,
  onRetry,
}: {
  branches: Branch[];
  value: string;
  onChange: (branchId: string) => void;
  /** Given when the branches could not be loaded. */
  onRetry?: () => void;
}) {
  const t = useTranslations("Shift");
  const te = useTranslations("Errors");
  if (onRetry)
    return (
      <Plate role="status" className="flex flex-wrap items-center gap-x-3">
        <span className="min-w-0 flex-1 basis-52">{t("branchesFailed")}</span>
        <Button variant="ghost" onClick={onRetry}>
          {te("retry")}
        </Button>
      </Plate>
    );
  if (branches.length < 2) return null;
  return (
    <SelectField
      label={<Label>{t("branch")}</Label>}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
      <option value="">{t("noBranch")}</option>
    </SelectField>
  );
}

const closedShop = () => shopPic({ color: NEUTRAL_JOB, letter: "", open: false, size: "medium" });

/** A shift needs a job, and there is none yet. */
export function NoJobs({ onLeave }: { onLeave: () => void }) {
  const t = useTranslations("Shift");
  return (
    <EmptyState
      icon={<Sprite pic={closedShop} />}
      title={t("noJobsTitle")}
      body={t("noJobsBody")}
      action={
        <TownLink href="/settings#jobs" onClick={onLeave} className={buttonClass("primary")}>
          {t("noJobsAction")}
        </TownLink>
      }
    />
  );
}
