"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import { SlipButton } from "@/components/ui/panel";
import { ErrorState, Loading } from "@/components/ui/states";
import type { LimitSettings, VacationPeriod } from "@/lib/api";
import { daysBetween } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";

import { BackToList, SavedNote } from "./box-parts";
import { MonthSheets } from "./month-sheets";
import { SettingBox } from "./room-box";
import { TodayAnswer } from "./today-answer";
import { useRowFocus } from "./use-row-focus";
import { VacationForm } from "./vacation-editor";

/** The university's long vacations, which decide where the 40h limit counts. */
export function VacationsBox({
  limits,
  onClose,
}: {
  limits: LimitSettings | undefined;
  onClose: () => void;
}) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const vacations = useQuery("vacations", (a) => a.listVacations());
  /** null: the list; "new" or the vacation that is open. */
  const [editing, setEditing] = useState<VacationPeriod | "new" | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [saved, setSaved] = useState(false);
  const { box, giveBack } = useRowFocus<HTMLDivElement>(vacations.data?.map((v) => v.id));
  const show = (next: VacationPeriod | "new" | null, done = false) => {
    if (!next) giveBack(editing && editing !== "new" ? editing.id : null);
    setUnsaved(false);
    setSaved(done);
    setEditing(next);
  };
  const why = (
    <p>
      <b>{t("vacationsWhyTitle")}</b> {t("vacationsWhy")}
    </p>
  );

  if (editing) {
    return (
      <SettingBox
        title={editing === "new" ? t("addVacation") : t("editVacation")}
        unsaved={unsaved}
        onClose={onClose}
      >
        <BackToList label={t("allVacations")} unsaved={unsaved} onBack={() => show(null)} />
        <VacationForm
          vacation={editing === "new" ? undefined : editing}
          onUnsaved={setUnsaved}
          onDone={() => show(null, true)}
        />
        {why}
      </SettingBox>
    );
  }
  return (
    <SettingBox title={t("vacationsTitle")} description={t("vacationsBody")} onClose={onClose}>
      {limits ? (
        <p>
          {t("vacationsRule", {
            week: f.duration(limits.vacationWindowCapMinutes),
            day: f.duration(limits.vacationDailyCapMinutes),
          })}
        </p>
      ) : null}
      <div ref={box} className="flex flex-col gap-4">
        {vacations.error ? (
          <ErrorState error={vacations.error} onRetry={vacations.refetch} />
        ) : !vacations.data ? (
          <Loading />
        ) : vacations.data.length === 0 ? (
          <p className="font-bold">{t("noVacations")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {vacations.data.map((v) => (
              <li key={v.id}>
                <VacationRow vacation={v} onOpen={() => show(v)} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button data-add="" onClick={() => show("new")}>
            <PixelIcon name="plus" />
            {t("addVacation")}
          </Button>
          <SavedNote show={saved} />
        </div>
      </div>
      {why}
      <TodayAnswer />
    </SettingBox>
  );
}

function VacationRow({ vacation: v, onOpen }: { vacation: VacationPeriod; onOpen: () => void }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  return (
    <SlipButton data-row={v.id} className="pb-2.5!" onClick={onOpen}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
        <MonthSheets days={v} />
        <span className="min-w-28 flex-1">
          <span className="block font-bold wrap-anywhere">{v.label || t("vacationUnnamed")}</span>{" "}
          <span className="block text-tight text-soft">
            {t("vacationDates", {
              range: f.range(v.startDate, v.endDate),
              count: daysBetween(v.startDate, v.endDate) + 1,
            })}
          </span>
        </span>
      </span>
    </SlipButton>
  );
}
