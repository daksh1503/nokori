"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading } from "@/components/ui/states";
import type { Job } from "@/lib/api";
import { hangerPic } from "@/lib/pixel/room";
import { useQuery } from "@/lib/query";

import { BackToList } from "./box-parts";
import { SettingBox } from "./room-box";
import { Branches } from "./branches";
import { JobEnd, JobForm } from "./job-editor";
import { Hook, JobHook, Rail } from "./job-hooks";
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
      <SettingBox title={job.name} isTyped unsaved={unsaved} onClose={onClose}>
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
      <Rail>
        {shown.map((job) => (
          <li key={job.id} className="min-w-0">
            <JobHook job={job} onOpen={() => onOpen(job.id)} />
          </li>
        ))}
        <li className="flex min-w-0 flex-col">
          <Hook pic={hangerPic} />
          <Button data-add="" className="mx-1" onClick={onAdd}>
            <PixelIcon name="plus" />
            {t("addJob")}
          </Button>
        </li>
      </Rail>
      {archived.length > 0 ? (
        <Button
          variant="ghost"
          className="self-start"
          aria-expanded={showArchived}
          onClick={() => setShowArchived((s) => !s)}
        >
          {t(showArchived ? "hideArchived" : "showArchived", { count: archived.length })}
        </Button>
      ) : null}
    </>
  );
}
