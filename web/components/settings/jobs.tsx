"use client";

import { ChevronDown, MapPin, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { ErrorState, Loading } from "@/components/ui/states";
import type { Job } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";

import { JobSheet } from "./job-editor";
import { JobLight } from "./job-light";
import { Ghost, Section } from "./section";

export function JobsSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const jobs = useQuery("jobs", (a) => a.listJobs());
  const [editing, setEditing] = useState<Job | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = (jobs.data ?? []).filter((j) => !j.archived);
  const archived = (jobs.data ?? []).filter((j) => j.archived);

  return (
    <Section id="jobs" title={title} sub={t("jobsBody")}>
      {jobs.data ? (
        <>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
            {active.map((j) => (
              <li key={j.id} className="min-w-0">
                <JobEntry job={j} onEdit={() => setEditing(j)} />
              </li>
            ))}
            {/* Fills the empty place beside an odd number of jobs. */}
            <li className={active.length % 2 ? "" : "md:col-span-2"}>
              <AddJob onClick={() => setEditing("new")} empty={active.length === 0} />
            </li>
          </ul>
          {archived.length > 0 ? (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowArchived((s) => !s)}
                aria-expanded={showArchived}
                className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-surface hover:text-foreground"
              >
                {t(showArchived ? "hideArchived" : "showArchived", { count: archived.length })}
                <ChevronDown
                  className={`size-4 transition-transform duration-200 ease-(--ease-out) ${showArchived ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
              {showArchived ? (
                <ul className="animate-fade mt-2 grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
                  {archived.map((j) => (
                    <li key={j.id} className="min-w-0">
                      <JobEntry job={j} onEdit={() => setEditing(j)} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      ) : jobs.error ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : (
        <Loading>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
            {[0, 1].map((i) => (
              <Ghost key={i}>
                <JobFace name="–" wage={0} transport={0} color="#475569" />
              </Ghost>
            ))}
            <Ghost className="md:col-span-2">
              <AddJob onClick={() => undefined} />
            </Ghost>
          </div>
        </Loading>
      )}
      <JobSheet
        job={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </Section>
  );
}

function AddJob({ onClick, empty = false }: { onClick: () => void; empty?: boolean }) {
  const t = useTranslations("Settings");
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full min-h-16 w-full flex-col items-center justify-center rounded-3xl border-2 border-dashed border-border px-5 py-4 text-muted transition-colors duration-150 hover:border-accent hover:text-accent-strong"
    >
      <span className="flex items-center gap-2 font-semibold">
        <Plus className="size-5" aria-hidden="true" />
        {t("addJob")}
      </span>
      {empty ? <span className="mt-1 text-sm">{t("noJobs")}</span> : null}
    </button>
  );
}

function JobEntry({ job, onEdit }: { job: Job; onEdit: () => void }) {
  const branches = useQuery(`branches:${job.id}`, (api) => api.listBranches(job.id));
  return (
    <button
      type="button"
      onClick={onEdit}
      className="group flex h-full w-full rounded-3xl bg-card text-left shadow-card outline-accent transition-transform duration-150 ease-(--ease-out) hover:outline-2 active:scale-[0.985]"
    >
      <JobFace
        name={job.name}
        color={job.color}
        wage={job.hourlyWageYen}
        transport={job.transportYenPerShift}
        archived={job.archived}
        branches={branches.data?.filter((b) => !b.archived).map((b) => b.name)}
      />
    </button>
  );
}

function JobFace({
  name,
  color,
  wage,
  transport,
  archived = false,
  branches,
}: {
  name: string;
  color: string;
  wage: number;
  transport: number;
  archived?: boolean;
  /** Undefined while they load; the line keeps its place. */
  branches?: string[];
}) {
  const t = useTranslations("Settings");
  const f = useFormat();
  return (
    <span className="flex w-full gap-4 p-4 sm:gap-5 sm:p-5">
      <JobLight color={color} off={archived} className="min-h-28 w-12" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-start gap-3">
          <span className="line-clamp-2 min-w-0 flex-1 text-xl leading-tight font-bold tracking-tight wrap-anywhere">
            {name}
          </span>
          <Pencil
            className="mt-1 size-4 shrink-0 text-muted transition-colors duration-150 group-hover:text-accent-strong"
            aria-hidden="true"
          />
        </span>
        {archived ? (
          <span className="mt-1 text-sm font-semibold text-muted">{t("archived")}</span>
        ) : null}
        <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-muted tabular-nums">
          <span className="font-semibold text-foreground">
            {t("wagePerHour", { amount: f.yen(wage) })}
          </span>
          {transport > 0 ? (
            <span className="text-sm">{t("transportValue", { amount: f.yen(transport) })}</span>
          ) : null}
        </span>
        <span className="mt-auto flex min-h-6 items-start gap-1.5 pt-1.5 text-sm text-muted">
          {branches ? (
            <span className="animate-fade flex min-w-0 items-start gap-1.5">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2 wrap-anywhere">
                {branches.length
                  ? new Intl.ListFormat(f.locale, { type: "unit", style: "short" }).format(branches)
                  : t("oneLocation")}
              </span>
            </span>
          ) : null}
        </span>
      </span>
    </span>
  );
}
