"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { BackToList } from "@/components/settings/box-parts";
import { useRowFocus } from "@/components/settings/use-row-focus";
import { VacationForm } from "@/components/settings/vacation-editor";
import { Button } from "@/components/ui/button";
import { SlipButton } from "@/components/ui/panel";
import { ErrorState, Loading } from "@/components/ui/states";
import type { LimitSettings, VacationPeriod } from "@/lib/api";
import { useFormat } from "@/lib/format";
import type { QueryResult } from "@/lib/query";

import type { FormState } from "./form-state";

/** Step 3: the official long vacations, the only days with the wider limit. */
export function VacationsStep({
  limits,
  vacations,
  onForm,
}: {
  limits: LimitSettings | undefined;
  vacations: QueryResult<VacationPeriod[]>;
  onForm: (form: FormState) => void;
}) {
  const t = useTranslations("Onboarding");
  const ts = useTranslations("Settings");
  const f = useFormat();
  const [open, setOpen] = useState<VacationPeriod | "new" | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const list = vacations.data;
  const isOpen = open !== null;
  useEffect(() => onForm({ isOpen, unsaved }), [isOpen, unsaved, onForm]);

  const { box, giveBack } = useRowFocus<HTMLDivElement>(list?.map((v) => v.id));
  // The way back to the list takes the focus as well; the first field gets it after that.
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() =>
      box.current?.querySelector<HTMLElement>("form input")?.focus(),
    );
    return () => window.clearTimeout(timer);
  }, [isOpen, box]);
  const close = () => {
    setUnsaved(false);
    giveBack(open === null || open === "new" ? null : open.id);
    setOpen(null);
  };

  return (
    <div ref={box} className="flex flex-col gap-3">
      {limits ? (
        <p>
          {ts("vacationsRule", {
            week: f.duration(limits.vacationWindowCapMinutes),
            day: f.duration(limits.vacationDailyCapMinutes),
          })}
        </p>
      ) : null}
      <p>
        <b>{ts("vacationsWhyTitle")}</b> {ts("vacationsWhy")}
      </p>
      <p>{t("classesLater")}</p>
      {vacations.error && !list ? (
        <ErrorState error={vacations.error} onRetry={vacations.refetch} />
      ) : !list ? (
        <Loading />
      ) : open ? (
        <>
          <BackToList label={ts("allVacations")} unsaved={unsaved} onBack={close} />
          <VacationForm
            vacation={open === "new" ? undefined : open}
            onUnsaved={setUnsaved}
            onDone={close}
          />
        </>
      ) : (
        <>
          <ul className="flex flex-col gap-1">
            {list.map((v) => (
              <li key={v.id}>
                <SlipButton data-row={v.id} onClick={() => setOpen(v)}>
                  <span className="block font-bold wrap-anywhere">
                    {v.label || ts("vacationUnnamed")}
                  </span>
                  <span className="block text-tight text-soft">
                    {f.range(v.startDate, v.endDate)}
                  </span>
                </SlipButton>
              </li>
            ))}
          </ul>
          <Button
            variant="secondary"
            className="self-start"
            data-add=""
            onClick={() => setOpen("new")}
          >
            <PixelIcon name="plus" />
            {ts("addVacation")}
          </Button>
        </>
      )}
    </div>
  );
}
