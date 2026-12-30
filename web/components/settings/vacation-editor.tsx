"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useToday } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { ApiError, type VacationPeriod } from "@/lib/api";
import { daysBetween } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useApi, useCache } from "@/lib/query";

import { NotSavedYet, useFormOutcome } from "./saving";
import { useTyped } from "./use-typed";
import { YearStrip } from "./year-strip";

export function VacationSheet({
  vacation,
  open,
  onClose,
}: {
  vacation?: VacationPeriod;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Settings");
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={vacation ? t("editVacation") : t("addVacation")}
    >
      {open ? (
        <VacationForm key={vacation?.id ?? "new"} vacation={vacation} onDone={onClose} />
      ) : null}
    </Sheet>
  );
}

/** Add or edit one vacation period. Saving refreshes everything that depends on day kinds. */
export function VacationForm({
  vacation,
  onDone,
}: {
  vacation?: VacationPeriod;
  onDone: () => void;
}) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const te = useTranslations("Errors");
  const api = useApi();
  const cache = useCache();
  const toast = useToast();
  const { typed, change, isStill } = useTyped({
    label: vacation?.label ?? "",
    start: vacation?.startDate ?? "",
    end: vacation?.endDate ?? "",
  });
  const { label, start, end } = typed;
  /** Made by this form while more was typed into it: the next save changes this one. */
  const [made, setMade] = useState<VacationPeriod>();
  const [unsaved, setUnsaved] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const f = useFormat();
  const today = useToday();
  const endBeforeStart = !!start && !!end && end < start;
  const placed = start && end && !endBeforeStart;

  const { done, failed, isHere } = useFormOutcome(setError);
  const refresh = () => cache.invalidate("vacations", "status", "calendar");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (endBeforeStart) return;
    setBusy(true);
    setError(undefined);
    const sent = typed;
    const target = vacation ?? made;
    try {
      const input = { label: label.trim(), startDate: start, endDate: end };
      const saved = target
        ? await api.updateVacation(target.id, input)
        : await api.createVacation(input);
      refresh();
      if (isHere() && !isStill(sent)) {
        setMade(saved);
        setUnsaved(true);
        return;
      }
      toast({ kind: "success", message: t("vacationSaved") });
      done(onDone);
    } catch (err) {
      failed(err instanceof ApiError ? err.message : te("generic"));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!vacation) return;
    try {
      await api.deleteVacation(vacation.id);
      refresh();
      toast({ kind: "success", message: t("vacationDeleted") });
      done(onDone);
    } catch (err) {
      failed(err instanceof ApiError ? err.message : te("generic"));
    }
  };

  return (
    <form onSubmit={save} className="grid gap-5">
      {/* The period, placed on the academic year as the dates are chosen. */}
      <div className="rounded-2xl border border-border p-4">
        <YearStrip
          today={today}
          periods={placed ? [{ id: "draft", label, startDate: start, endDate: end }] : []}
        />
        <p className="mt-4 text-sm font-semibold tabular-nums" aria-live="polite">
          {placed
            ? t("vacationPlaced", {
                range: f.range(start, end),
                count: daysBetween(start, end) + 1,
              })
            : t("vacationUnplaced")}
        </p>
      </div>
      <TextField
        id="vacation-label"
        label={t("vacationLabel")}
        placeholder={t("vacationLabelPlaceholder")}
        value={label}
        maxLength={100}
        onChange={(e) => change({ label: e.target.value })}
      />
      <div className="grid gap-4 min-[400px]:grid-cols-2">
        <TextField
          id="vacation-start"
          type="date"
          label={t("vacationStart")}
          value={start}
          required
          onChange={(e) => change({ start: e.target.value })}
        />
        <TextField
          id="vacation-end"
          type="date"
          label={t("vacationEnd")}
          value={end}
          min={start || undefined}
          required
          error={endBeforeStart ? t("vacationEndBeforeStart") : undefined}
          onChange={(e) => change({ end: e.target.value })}
        />
      </div>
      {error ? (
        <p role="alert" className="rounded-xl bg-over-soft p-3 text-sm font-medium text-over">
          {error}
        </p>
      ) : unsaved ? (
        <NotSavedYet />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {vacation ? (
          <Button
            variant="danger"
            size="lg"
            onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
            onBlur={() => setConfirmDelete(false)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {confirmDelete ? t("deleteConfirm") : tc("delete")}
          </Button>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="flex-1"
          disabled={busy || !start || !end || endBeforeStart}
        >
          {busy ? tc("saving") : vacation || made ? t("saveVacation") : t("addVacation")}
        </Button>
      </div>
    </form>
  );
}
