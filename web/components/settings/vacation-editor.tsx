"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import type { VacationPeriod } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

import { Refused, SaveRow, goToProblem } from "./box-parts";
import { useTryOn } from "./room-box";
import { useAsking } from "./use-asking";
import { useSaving } from "./use-saving";
import { useTyped } from "./use-typed";

const wordsOf = (v: VacationPeriod | undefined) => ({
  label: v?.label ?? "",
  start: v?.startDate ?? "",
  end: v?.endDate ?? "",
});

const byStart = (a: VacationPeriod, b: VacationPeriod) => a.startDate.localeCompare(b.startDate);

/** Adds, changes or removes one vacation. The hours of every day in it change with it. */
export function VacationForm({
  vacation: opened,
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
  // As the server has it: a new one is known here once it is saved.
  const [vacation, setVacation] = useState(opened);
  const { typed, change, isStill } = useTyped(wordsOf(opened));
  const { label, start, end } = typed;
  const [tried, setTried] = useState(false);
  const { asking, trigger, ask, drop } = useAsking();
  const known = wordsOf(vacation);
  const unsaved = label !== known.label || start !== known.start || end !== known.end;
  useEffect(() => onUnsaved?.(unsaved), [unsaved, onUnsaved]);

  // The calendar on the wall turns to the month and marks the days.
  useTryOn({
    vacation: { id: vacation?.id ?? null, startDate: start, endDate: end },
    isSaved: !unsaved,
  });

  const backwards = !!start && !!end && end < start;
  /** The list is right at once, so the wall does not show the old dates for a moment. */
  const show = (next: (all: VacationPeriod[]) => VacationPeriod[]) =>
    cache.update<VacationPeriod[]>("vacations", next);
  const HOURS = ["vacations", "status", "calendar"];
  const write = (field: keyof typeof typed) => (e: { target: { value: string } }) => {
    saving.touch();
    change({ [field]: e.target.value });
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setTried(true);
    if (!start || !end || backwards) return goToProblem(form);
    const input = { label: label.trim(), startDate: start, endDate: end };
    const done = await saving.run(() =>
      cache.change(HOURS, async () => {
        const now = vacation
          ? await api.updateVacation(vacation.id, input)
          : await api.createVacation(input);
        show((all) => [...all.filter((v) => v.id !== now.id), now].sort(byStart));
        setVacation(now);
      }),
    );
    if (!done) return goToProblem(form);
    setTried(false);
    // What was typed in the meantime is not saved: the form stays.
    if (isStill(typed)) onDone();
  };
  const remove = async () => {
    if (!vacation) return;
    const gone = await saving.run(() =>
      cache.change(HOURS, async () => {
        await api.deleteVacation(vacation.id);
        show((all) => all.filter((v) => v.id !== vacation.id));
      }),
    );
    if (gone) onDone();
    else drop();
  };
  const endError = backwards
    ? t("vacationEndBeforeStart")
    : tried && !end
      ? t("dateMissing")
      : saving.at("dates");

  return (
    <form onSubmit={save} noValidate className="@container flex flex-col gap-4">
      <TextField
        label={t("vacationLabel")}
        placeholder={t("vacationLabelPlaceholder")}
        hint={t("optional")}
        value={label}
        maxLength={100}
        error={saving.at("label")}
        onChange={write("label")}
      />
      <div className="grid gap-4 @min-[21rem]:grid-cols-2">
        <TextField
          type="date"
          label={t("vacationStart")}
          value={start}
          required
          error={tried && !start ? t("dateMissing") : undefined}
          onChange={write("start")}
        />
        <TextField
          type="date"
          label={t("vacationEnd")}
          value={end}
          min={start || undefined}
          required
          error={endError}
          onChange={write("end")}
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
        <SaveRow saved={false} unsaved={unsaved} busy={saving.busy}>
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
