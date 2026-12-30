"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import type { Job, JobInput } from "@/lib/api";
import { useApi, useCache, useQuery } from "@/lib/query";

import { Refused, SaveRow, goToProblem } from "./box-parts";
import { ColorField, ShopPreview } from "./color-field";
import { nextColor } from "./job-colors";
import { useTryOn } from "./room-box";
import { useAsking } from "./use-asking";
import { useSaving } from "./use-saving";

/** Longer than any amount the API takes, short enough for it to read. */
const MOST_DIGITS = 8;

type Draft = { name: string; color: string; wage: string; transport: string; closeDay: string };

const draftOf = (job: Job | undefined, color: string): Draft => ({
  name: job?.name ?? "",
  color: job?.color ?? color,
  wage: job ? String(job.hourlyWageYen) : "",
  transport: job?.transportYenPerShift ? String(job.transportYenPerShift) : "",
  closeDay: job?.payPeriodCloseDay ? String(job.payPeriodCloseDay) : "",
});

const inputOf = (d: Draft): JobInput => ({
  name: d.name.trim(),
  color: d.color,
  hourlyWageYen: Number(d.wage),
  transportYenPerShift: Number(d.transport) || 0,
  payPeriodCloseDay: d.closeDay === "" ? null : Number(d.closeDay),
});

const isWhole = (text: string) => /^\d+$/.test(text);
const isPayDay = (text: string) => isWhole(text) && Number(text) >= 1 && Number(text) <= 31;

/** The fields that cannot be sent as they are. */
export const jobFaults = (d: Draft) => ({
  name: d.name.trim() === "",
  noWage: d.wage === "",
  wage: d.wage !== "" && !isWhole(d.wage),
  transport: d.transport !== "" && !isWhole(d.transport),
  closeDay: d.closeDay !== "" && !isPayDay(d.closeDay),
});

const isSame = (a: Draft, b: Draft) =>
  (Object.keys(a) as (keyof Draft)[]).every((k) => a[k] === b[k]);

/** Adds or changes one job. `justAdded` says "Saved" for a job that was new a moment ago. */
export function JobForm({
  job: opened,
  justAdded = false,
  onDone,
  onUnsaved,
}: {
  job?: Job;
  justAdded?: boolean;
  onDone: (job: Job) => void;
  onUnsaved?: (unsaved: boolean) => void;
}) {
  const t = useTranslations("Settings");
  const te = useTranslations("Errors.codes");
  const api = useApi();
  const cache = useCache();
  const saving = useSaving();
  const jobs = useQuery("jobs", (a) => a.listJobs());
  // A new job is known here once it is saved, also while the form stays open.
  const [added, setAdded] = useState<Job>();
  const job = opened ?? added;
  // A new job gets the first free colour until the student picks one.
  const [typed, setTyped] = useState<Partial<Draft>>({});
  const latest = useRef(typed);
  const [tried, setTried] = useState(false);
  // Kept on offer after another one was saved, for a change of mind.
  const [firstColor] = useState(job?.color);
  const base = draftOf(job, nextColor(jobs.data));
  const draft = { ...base, ...typed };
  const unsaved = !isSame(draft, base);
  useEffect(() => onUnsaved?.(unsaved), [unsaved, onUnsaved]);
  // Its uniform hangs in the room as it is described here.
  useTryOn({
    job: { id: job?.id ?? null, name: draft.name, color: draft.color },
    isSaved: !!job && !unsaved,
  });

  const change = (patch: Partial<Draft>) => {
    saving.touch();
    latest.current = { ...latest.current, ...patch };
    setTyped(latest.current);
  };
  const faults = jobFaults(draft);
  const shown: Partial<typeof faults> = tried ? faults : {};

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setTried(true);
    if (Object.values(faults).some(Boolean)) return goToProblem(form);
    const isSaved = await saving.run(async () => {
      const input = inputOf(draft);
      const done = job ? await api.updateJob(job.id, input) : await api.createJob(input);
      cache.update<Job[]>("jobs", (list) =>
        list.some((j) => j.id === done.id)
          ? list.map((j) => (j.id === done.id ? done : j))
          : [...list, done],
      );
      cache.invalidate("jobs");
      // What was typed in the meantime is not saved: it stays.
      const kept = Object.entries(latest.current).filter(([k, v]) => v !== draft[k as keyof Draft]);
      latest.current = Object.fromEntries(kept);
      setTyped(latest.current);
      setTried(false);
      if (kept.length) setAdded(done);
      else onDone(done);
    });
    if (!isSaved) goToProblem(form);
  };

  return (
    <form onSubmit={save} noValidate className="@container flex flex-col gap-4">
      <TextField
        label={t("jobName")}
        placeholder={t("jobNamePlaceholder")}
        value={draft.name}
        required
        maxLength={100}
        error={shown.name ? t("jobNameMissing") : saving.at("name")}
        onChange={(e) => change({ name: e.target.value })}
      />
      <div className="flex flex-col gap-3">
        <ColorField
          value={draft.color}
          kept={firstColor}
          error={saving.at("color")}
          onChange={(color) => change({ color })}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ShopPreview color={draft.color} name={draft.name} />
          <p className="min-w-40 flex-1 text-tight text-soft">{t("shopHint")}</p>
        </div>
      </div>
      <div className="grid gap-4 @min-[21rem]:grid-cols-2">
        <TextField
          inputMode="numeric"
          maxLength={MOST_DIGITS}
          autoComplete="off"
          label={t("wage")}
          value={draft.wage}
          required
          error={
            shown.noWage
              ? t("wageMissing")
              : shown.wage
                ? te("invalid_hourlyWageYen")
                : saving.at("hourlyWageYen")
          }
          onChange={(e) => change({ wage: e.target.value })}
        />
        <TextField
          inputMode="numeric"
          maxLength={MOST_DIGITS}
          autoComplete="off"
          label={t("transport")}
          hint={t("optional")}
          value={draft.transport}
          error={
            shown.transport ? te("invalid_transportYenPerShift") : saving.at("transportYenPerShift")
          }
          onChange={(e) => change({ transport: e.target.value })}
        />
      </div>
      <TextField
        inputMode="numeric"
        autoComplete="off"
        label={t("closeDay")}
        hint={t("closeDayHint")}
        value={draft.closeDay}
        error={shown.closeDay ? te("invalid_payPeriodCloseDay") : saving.at("payPeriodCloseDay")}
        onChange={(e) => change({ closeDay: e.target.value })}
      />
      <SaveRow
        saved={!unsaved && (saving.saved || justAdded)}
        unsaved={unsaved}
        busy={saving.busy}
      />
      {/* Below Save, so that Save does not move when it is pressed again. */}
      <Refused>
        {saving.elsewhere(
          "name",
          "color",
          "hourlyWageYen",
          "transportYenPerShift",
          "payPeriodCloseDay",
        )}
      </Refused>
    </form>
  );
}

/** Archive and remove: what happens to a job the student has left. */
export function JobEnd({ job, onRemoved }: { job: Job; onRemoved: () => void }) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const api = useApi();
  const cache = useCache();
  const saving = useSaving();
  const { asking, trigger, ask, drop } = useAsking();

  const archive = () =>
    saving.run(async () => {
      const done = await api.updateJob(job.id, { archived: !job.archived });
      cache.update<Job[]>("jobs", (list) => list.map((j) => (j.id === done.id ? done : j)));
    });
  const remove = async () => {
    const gone = await saving.run(async () => {
      await api.deleteJob(job.id);
      cache.invalidate("jobs", "shifts", "status", "calendar");
    });
    if (gone) onRemoved();
    else drop();
  };

  return (
    <section aria-labelledby="job-end" className="flex flex-col gap-2">
      <h3 id="job-end" className="text-lead font-bold">
        {t("jobEnd")}
      </h3>
      <p>{job.archived ? t("archivedHint") : t("archiveHint")}</p>
      <Refused>
        {saving.at("job_has_shifts") ? t("jobHasShifts") : saving.elsewhere("job_has_shifts")}
      </Refused>
      {asking ? (
        <Confirm
          title={t("removeAsk", { name: job.name })}
          yes={t("remove")}
          no={t("keep")}
          busy={saving.busy ? t("removing") : undefined}
          onYes={remove}
          onNo={drop}
        >
          <p>{t("removeJobBody")}</p>
        </Confirm>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            busy={saving.busy ? tc("saving") : undefined}
            onClick={archive}
          >
            {job.archived ? t("unarchive") : t("archive")}
          </Button>
          <Button ref={trigger} variant="ghost" onClick={ask}>
            {t("removeJob")}
          </Button>
        </div>
      )}
    </section>
  );
}
