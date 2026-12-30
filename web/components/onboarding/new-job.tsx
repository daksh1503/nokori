"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import { goToProblem, Refused, SaveRow } from "@/components/settings/box-parts";
import { jobFaults } from "@/components/settings/job-editor";
import { nextColor } from "@/components/settings/job-colors";
import { useSaving } from "@/components/settings/use-saving";
import { useTyped } from "@/components/settings/use-typed";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import type { Job } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

import { ColorRow } from "./color-row";

const nothing: { name: string; wage: string; picked: string | null } = {
  name: "",
  wage: "",
  picked: null,
};

/** Only what a job needs to begin with; the rest can be added when it is opened. */
export function NewJob({
  jobs,
  takesFocus,
  onDone,
  onCancel,
  onUnsaved,
}: {
  jobs: Job[];
  /** It was opened by hand, so it takes the focus. */
  takesFocus: boolean;
  onDone: (job: Job) => void;
  onCancel?: () => void;
  onUnsaved: (unsaved: boolean) => void;
}) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const te = useTranslations("Errors.codes");
  const api = useApi();
  const cache = useCache();
  const saving = useSaving();
  const { typed, change, isStill } = useTyped(nothing);
  const { name, wage, picked } = typed;
  /** The job as the server has it, when something else was typed while it was saved. */
  const [added, setAdded] = useState<Job>();
  const [tried, setTried] = useState(false);
  const color = picked ?? added?.color ?? nextColor(jobs);
  const unsaved = added
    ? name !== added.name || wage !== String(added.hourlyWageYen) || color !== added.color
    : name !== "" || wage !== "" || picked !== null;
  useEffect(() => onUnsaved(unsaved), [unsaved, onUnsaved]);
  const faults = jobFaults({ name, color, wage, transport: "", closeDay: "" });

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setTried(true);
    if (Object.values(faults).some(Boolean)) return goToProblem(form);
    const isSaved = await saving.run(async () => {
      const input = { name: name.trim(), color, hourlyWageYen: Number(wage) };
      const job = added
        ? await api.updateJob(added.id, input)
        : await api.createJob({ ...input, transportYenPerShift: 0, payPeriodCloseDay: null });
      cache.update<Job[]>("jobs", (list) => [...list.filter((j) => j.id !== job.id), job]);
      cache.invalidate("jobs");
      setTried(false);
      // What was typed in the meantime is not saved: the form stays.
      if (isStill(typed)) onDone(job);
      else setAdded(job);
    });
    if (!isSaved) goToProblem(form);
  };

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 min-[26.875em]:grid-cols-2">
        <TextField
          label={t("jobName")}
          placeholder={t("jobNamePlaceholder")}
          value={name}
          required
          autoFocus={takesFocus}
          maxLength={100}
          error={tried && faults.name ? t("jobNameMissing") : saving.at("name")}
          onChange={(e) => {
            saving.touch();
            change({ name: e.target.value });
          }}
        />
        <TextField
          type="number"
          inputMode="numeric"
          min={0}
          label={t("wage")}
          value={wage}
          required
          error={
            tried && faults.noWage
              ? t("wageMissing")
              : tried && faults.wage
                ? te("invalid_hourlyWageYen")
                : saving.at("hourlyWageYen")
          }
          onChange={(e) => {
            saving.touch();
            change({ wage: e.target.value });
          }}
        />
      </div>
      <ColorRow
        value={color}
        error={saving.at("color")}
        onChange={(picked) => change({ picked })}
      />
      <SaveRow saved={false} unsaved={!!added && unsaved} busy={saving.busy}>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel}>
            {tc("cancel")}
          </Button>
        ) : null}
      </SaveRow>
      {/* Below Save, so that Save does not move when it is pressed again. */}
      <Refused>{saving.elsewhere("name", "color", "hourlyWageYen")}</Refused>
    </form>
  );
}
