"use client";

import { clockAfter } from "@/lib/clock";
import { land } from "@/lib/focus";
import { Plus, Wand2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useUser } from "@/components/app-shell";
import { useState } from "react";

import { CheckPending, CheckResult, SpokenVerdict } from "@/components/check-result";
import { Planner, PlannerHeader, useMarks } from "@/components/sheets/planner";
import { BreakField } from "@/components/shift-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetFooter, SheetScroll } from "@/components/ui/sheet";
import { addMinutesToTime, isValidDate, isValidTime, spanMinutes } from "@/lib/dates";
import { useQuery } from "@/lib/query";
import { useLiveCheck } from "@/lib/use-live-check";

export type CheckValues = { date: string; start: string; end: string; breakMinutes: string };

export function CheckSheet({
  initial,
  onClose,
  onAdd,
}: {
  initial: CheckValues | null;
  onClose: () => void;
  onAdd: (v: CheckValues) => void;
}) {
  const t = useTranslations("Check");
  return (
    <Sheet
      bare
      open={initial !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t("title")}
      description={t("description")}
      className="h-[94dvh] sm:h-[min(840px,calc(100dvh-32px))]"
    >
      {initial ? <CheckBody initial={initial} onAdd={onAdd} onClose={onClose} /> : null}
    </Sheet>
  );
}

function CheckBody({
  initial,
  onAdd,
  onClose,
}: {
  initial: CheckValues;
  onAdd: (v: CheckValues) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Check");
  const ts = useTranslations("Shift");
  const tc = useTranslations("Common");
  const { timezone } = useUser();
  const [v, setV] = useState(initial);
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const breakMinutes = Number(v.breakMinutes) || 0;
  const timed = isValidTime(v.start) && isValidTime(v.end);
  const breakError =
    breakMinutes < 0 ||
    !Number.isInteger(breakMinutes) ||
    (timed && breakMinutes >= spanMinutes(v.start, v.end))
      ? ts("breakTooLong")
      : undefined;
  const live = useLiveCheck(
    isValidDate(v.date) && timed && !breakError
      ? { date: v.date, start: v.start, end: v.end, breakMinutes }
      : null,
  );
  const marks = useMarks(live, v, breakMinutes);
  const set = (patch: Partial<CheckValues>) => setV((cur) => ({ ...cur, ...patch }));
  const check = live.error ? undefined : live.check;
  const clear = !!check && !check.overlaps.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PlannerHeader start={v.start} />
      <SheetScroll>
        <Planner id="check" when={v} onChange={set} jobs={jobs.data ?? []} marks={marks} />
        <SpokenVerdict check={check} waiting={live.loading || !!live.error} />
        {check ? (
          <CheckResult
            check={check}
            jobs={jobs.data}
            onDate={(date) => set({ date })}
            action={
              clear && check.maxSafeMinutes > 0 && check.proposedMinutes > check.maxSafeMinutes ? (
                <Button
                  variant="skyGhost"
                  className="max-sm:w-full"
                  onClick={() => {
                    set({
                      end: addMinutesToTime(
                        "00:00",
                        clockAfter(v.date, v.start, check.maxSafeMinutes + breakMinutes, timezone),
                      ),
                    });
                    // This button goes once the shift fits: wait by the new answer.
                    land(document.getElementById("spoken-verdict"));
                  }}
                >
                  <Wand2 className="size-4" aria-hidden="true" />
                  {t("useMaxSafe")}
                </Button>
              ) : null
            }
          />
        ) : (
          <CheckPending loading={live.loading} error={live.error} />
        )}
        <div className="max-w-[260px] px-5 py-5 sm:px-7">
          <BreakField
            id="check-break"
            value={v.breakMinutes}
            error={breakError}
            onChange={(b) => set({ breakMinutes: b })}
          />
        </div>
      </SheetScroll>
      <SheetFooter>
        <Button variant="ghost" onClick={onClose}>
          {tc("done")}
        </Button>
        {clear && check.safe ? (
          <Button className="max-sm:flex-1" onClick={() => onAdd(v)}>
            <Plus className="size-4" aria-hidden="true" />
            {t("addThis")}
          </Button>
        ) : null}
      </SheetFooter>
    </div>
  );
}
