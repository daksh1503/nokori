"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { JobName } from "@/components/job-name";
import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import { SlipButton } from "@/components/ui/panel";
import { ErrorState, Loading } from "@/components/ui/states";
import type { Job } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";

import { BackToList, SettingBox } from "./box-parts";
import { Branches } from "./branches";
import { JobEnd, JobForm } from "./job-editor";
import { useRowFocus } from "./use-row-focus";

type View = { kind: "list" } | { kind: "new" } | { kind: "job"; id: string; justAdded: boolean };

/** All jobs, and one job with its colour, pay and branches. */
export function JobsBox({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Settings");
  const jobs = useQuery("jobs", (a) => a.listJobs());
  const [view, setView] = useState<View>({ kind: "list" });
  const [formUnsaved, setFormUnsaved] = useState(false);
  const [branchUnsaved, setBranchUnsaved] = useState(false);
  const unsaved = formUnsaved || branchUnsaved;
  const { box, giveBack } = useRowFocus<HTMLDivElement>(jobs.data?.map((j) => j.id));
  const show = (next: View) => {
    if (next.kind === "list") giveBack(view.kind === "job" ? view.id : null);
    setFormUnsaved(false);
    setBranchUnsaved(false);
    setView(next);
  };
  const job = view.kind === "job" ? jobs.data?.find((j) => j.id === view.id) : undefined;
  const back = (
    <BackToList
      key={view.kind}
      label={t("allJobs")}
      unsaved={unsaved}
      onBack={() => show({ kind: "list" })}
    />
  );

  if (view.kind === "new") {
    return (
      <SettingBox title={t("addJob")} unsaved={unsaved} onClose={onClose}>
        {back}
        <JobForm
          onUnsaved={setFormUnsaved}
          onDone={(j) => show({ kind: "job", id: j.id, justAdded: true })}
        />
      </SettingBox>
    );
  }
  if (view.kind === "job" && job) {
    return (
      <SettingBox title={job.name} unsaved={unsaved} onClose={onClose}>
        {back}
        <JobForm
          key={job.id}
          job={job}
          justAdded={view.justAdded}
          onUnsaved={setFormUnsaved}
          onDone={() => undefined}
        />
        <Branches job={job} onUnsaved={setBranchUnsaved} />
        <JobEnd job={job} onRemoved={() => show({ kind: "list" })} />
      </SettingBox>
    );
  }
  return (
    <SettingBox title={t("jobsTitle")} description={t("jobsBody")} onClose={onClose}>
      {jobs.error ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : !jobs.data ? (
        <Loading />
      ) : (
        <div ref={box} className="flex flex-col gap-4">
          <JobList
            jobs={jobs.data}
            onOpen={(id) => show({ kind: "job", id, justAdded: false })}
            onAdd={() => show({ kind: "new" })}
          />
        </div>
      )}
    </SettingBox>
  );
}

function JobList({
  jobs,
  onOpen,
  onAdd,
}: {
  jobs: Job[];
  onOpen: (id: string) => void;
  onAdd: () => void;
}) {
  const t = useTranslations("Settings");
  const [showArchived, setShowArchived] = useState(false);
  const active = jobs.filter((j) => !j.archived);
  const archived = jobs.filter((j) => j.archived);
  const shown = showArchived ? [...active, ...archived] : active;
  return (
    <>
      {jobs.length === 0 ? <p>{t("noJobs")}</p> : null}
      <ul className="flex flex-col gap-1">
        {shown.map((job) => (
          <li key={job.id}>
            <JobRow job={job} onOpen={() => onOpen(job.id)} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button data-add="" onClick={onAdd}>
          <PixelIcon name="plus" />
          {t("addJob")}
        </Button>
        {archived.length > 0 ? (
          <Button
            variant="ghost"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((s) => !s)}
          >
            {t(showArchived ? "hideArchived" : "showArchived", { count: archived.length })}
          </Button>
        ) : null}
      </div>
    </>
  );
}

function JobRow({ job, onOpen }: { job: Job; onOpen: () => void }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  return (
    <SlipButton data-row={job.id} className="pb-2.5!" onClick={onOpen}>
      <JobName color={job.color} name={job.name} className="font-bold" />
      <span className="block text-tight text-soft">
        {t("wageValue", { amount: f.yen(job.hourlyWageYen) })}
        {job.archived ? ` ${t("archived")}` : ""}
      </span>
    </SlipButton>
  );
}
