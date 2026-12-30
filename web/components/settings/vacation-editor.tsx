"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import type { VacationPeriod } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

import { Refused, SaveRow, goToProblem } from "./box-parts";
import { useAsking } from "./use-asking";
import { useSaving } from "./use-saving";

/** Adds, changes or removes one vacation. The hours of every day in it change with it. */
export function VacationForm({
  vacation,
  onDone,
  onUnsaved,
}: {
  vacation?: VacationPeriod;
  onDone: () => void;
  onUnsaved?: (unsaved: boolean) => void;
}) {
  const t = useTranslations("Settings");
  const api = useApi();
  const cache = useCache();
  const saving = useSaving();
  const [label, setLabel] = useState(vacation?.label ?? "");
  const [start, setStart] = useState(vacation?.startDate ?? "");
  const [end, setEnd] = useState(vacation?.endDate ?? "");
  const [tried, setTried] = useState(false);
  const { asking, trigger, ask, drop } = useAsking();
  const unsaved =
    label !== (vacation?.label ?? "") ||
    start !== (vacation?.startDate ?? "") ||
    end !== (vacation?.endDate ?? "");
  useEffect(() => onUnsaved?.(unsaved), [unsaved, onUnsaved]);

  const backwards = !!start && !!end && end < start;
  const refresh = () => cache.invalidate("vacations", "status", "calendar");
  const typed = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    saving.touch();
    set(e.target.value);
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setTried(true);
    if (!start || !end || backwards) return goToProblem(form);
    const input = { label: label.trim(), startDate: start, endDate: end };
    const done = await saving.run(async () => {
      if (vacation) await api.updateVacation(vacation.id, input);
      else await api.createVacation(input);
      refresh();
    });
    if (done) onDone();
    else goToProblem(form);
  };
  const remove = async () => {
    if (!vacation) return;
    const gone = await saving.run(async () => {
      await api.deleteVacation(vacation.id);
      refresh();
    });
    if (gone) onDone();
    else drop();
  };
  const endError = backwards
    ? t("vacationEndBeforeStart")
    : tried && !end
      ? t("dateMissing")
      : saving.at("dates");

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <TextField
        label={t("vacationLabel")}
        placeholder={t("vacationLabelPlaceholder")}
        hint={t("optional")}
        value={label}
        maxLength={100}
        error={saving.at("label")}
        onChange={typed(setLabel)}
      />
      <div className="grid gap-4 min-[430px]:grid-cols-2">
        <TextField
          type="date"
          label={t("vacationStart")}
          value={start}
          required
          error={tried && !start ? t("dateMissing") : undefined}
          onChange={typed(setStart)}
        />
        <TextField
          type="date"
          label={t("vacationEnd")}
          value={end}
          min={start || undefined}
          required
          error={endError}
          onChange={typed(setEnd)}
        />
      </div>
      {asking && vacation ? (
        <Confirm
          title={t("removeAsk", { name: vacation.label || t("vacationUnnamed") })}
          yes={t("remove")}
          no={t("keep")}
          busy={saving.busy ? t("removing") : undefined}
          onYes={remove}
          onNo={drop}
        >
          <p>{t("removeVacationBody")}</p>
        </Confirm>
      ) : (
        <SaveRow saved={false} busy={saving.busy}>
          {vacation ? (
            <Button ref={trigger} variant="ghost" onClick={ask}>
              {t("remove")}
            </Button>
          ) : null}
        </SaveRow>
      )}
      {/* Below Save, so that Save does not move when it is pressed again. */}
      <Refused>{saving.elsewhere("label", "dates")}</Refused>
    </form>
  );
}
