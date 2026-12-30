"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { JobName } from "@/components/job-name";
import { PixelIcon } from "@/components/pixel-icon";
import { BackToList } from "@/components/settings/box-parts";
import { Branches } from "@/components/settings/branches";
import { JobForm } from "@/components/settings/job-editor";
import { useRowFocus } from "@/components/settings/use-row-focus";
import { Button } from "@/components/ui/button";
import { SlipButton } from "@/components/ui/panel";
import { ErrorState, Loading } from "@/components/ui/states";
import type { Job } from "@/lib/api";
import { useFormat } from "@/lib/format";
import type { QueryResult } from "@/lib/query";

import type { FormState } from "./form-state";
import { NewJob } from "./new-job";

/** Step 2: the places the student works, each with a colour, a wage and its branches. */
export function JobsStep({
  jobs,
  onForm,
}: {
  jobs: QueryResult<Job[]>;
  onForm: (form: FormState) => void;
}) {
  const t = useTranslations("Onboarding");
  /** "new" or the id of the job that is open; null shows the list. */
  const [open, setOpen] = useState<string | null>(null);
  const [formUnsaved, setFormUnsaved] = useState(false);
  const [branchUnsaved, setBranchUnsaved] = useState(false);
  const unsaved = formUnsaved || branchUnsaved;

  const list = jobs.data?.filter((j) => !j.archived);
  const job = list?.find((j) => j.id === open);
  const isAdding = open === "new" || list?.length === 0;
  const isOpen = isAdding || job !== undefined;
  useEffect(() => onForm({ isOpen, unsaved }), [isOpen, unsaved, onForm]);

  // The form of the very first job stays when that job comes into the list.
  const onNewUnsaved = useCallback((isUnsaved: boolean) => {
    setFormUnsaved(isUnsaved);
    if (isUnsaved) setOpen("new");
  }, []);

  const { box, giveBack } = useRowFocus<HTMLDivElement>(list?.map((j) => j.id));
  const close = (id: string | null) => {
    setFormUnsaved(false);
    setBranchUnsaved(false);
    giveBack(id);
    setOpen(null);
  };

  return (
    <div ref={box} className="flex flex-col gap-3">
      <p>{t("jobsBody")}</p>
      {jobs.error && !list ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : !list ? (
        <Loading />
      ) : job ? (
        <OpenJob
          job={job}
          unsaved={unsaved}
          onBack={() => close(job.id)}
          onFormUnsaved={setFormUnsaved}
          onBranchUnsaved={setBranchUnsaved}
        />
      ) : (
        <>
          <JobList
            jobs={list}
            onOpen={setOpen}
            onAdd={isAdding ? undefined : () => setOpen("new")}
          />
          {isAdding ? (
            <NewJob
              jobs={list}
              takesFocus={open === "new"}
              onDone={(added) => close(added.id)}
              onCancel={list.length ? () => close(null) : undefined}
              onUnsaved={onNewUnsaved}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

function JobList({
  jobs,
  onOpen,
  onAdd,
}: {
  jobs: Job[];
  onOpen: (id: string) => void;
  onAdd?: () => void;
}) {
  const t = useTranslations("Settings");
  const to = useTranslations("Onboarding");
  const f = useFormat();
  if (!jobs.length) return null;
  return (
    <>
      <ul className="flex flex-col gap-1">
        {jobs.map((job) => (
          <li key={job.id}>
            <SlipButton data-row={job.id} onClick={() => onOpen(job.id)}>
              <JobName color={job.color} name={job.name} className="font-bold" />
              <span className="block text-tight text-soft">
                {t("wageValue", { amount: f.yen(job.hourlyWageYen) })}
              </span>
            </SlipButton>
          </li>
        ))}
      </ul>
      {onAdd ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-tight">{to("jobsMore")}</p>
          <Button variant="secondary" data-add="" onClick={onAdd}>
            <PixelIcon name="plus" />
            {to("anotherJob")}
          </Button>
        </div>
      ) : null}
    </>
  );
}

/** One job with everything Settings knows about it. */
function OpenJob({
  job,
  unsaved,
  onBack,
  onFormUnsaved,
  onBranchUnsaved,
}: {
  job: Job;
  unsaved: boolean;
  onBack: () => void;
  onFormUnsaved: (unsaved: boolean) => void;
  onBranchUnsaved: (unsaved: boolean) => void;
}) {
  const t = useTranslations("Settings");
  return (
    <>
      <BackToList label={t("allJobs")} unsaved={unsaved} onBack={onBack} />
      <JobForm key={job.id} job={job} onUnsaved={onFormUnsaved} onDone={() => undefined} />
      <Branches job={job} onUnsaved={onBranchUnsaved} />
    </>
  );
}
