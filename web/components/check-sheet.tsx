"use client";

import { Plus, Wand2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { CheckResult } from "@/components/check-result";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { addMinutesToTime, isValidTime } from "@/lib/dates";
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
      open={initial !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t("title")}
      description={t("description")}
    >
      {initial ? <CheckBody initial={initial} onAdd={onAdd} /> : null}
    </Sheet>
  );
}

function CheckBody({ initial, onAdd }: { initial: CheckValues; onAdd: (v: CheckValues) => void }) {
  const t = useTranslations("Check");
  const ts = useTranslations("Shift");
  const [v, setV] = useState(initial);
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const breakMinutes = Number(v.breakMinutes) || 0;
  const valid = !!v.date && isValidTime(v.start) && isValidTime(v.end);
  const live = useLiveCheck(
    valid ? { date: v.date, start: v.start, end: v.end, breakMinutes } : null,
  );
  const set = (patch: Partial<CheckValues>) => setV((cur) => ({ ...cur, ...patch }));

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <TextField
            id="check-date"
            type="date"
            label={ts("date")}
            value={v.date}
            onChange={(e) => set({ date: e.target.value })}
          />
        </div>
        <TextField
          id="check-start"
          type="time"
          label={ts("start")}
          value={v.start}
          onChange={(e) => set({ start: e.target.value })}
        />
        <TextField
          id="check-end"
          type="time"
          label={ts("end")}
          value={v.end}
          onChange={(e) => set({ end: e.target.value })}
        />
        <div className="col-span-2">
          <TextField
            id="check-break"
            type="number"
            inputMode="numeric"
            min={0}
            step={5}
            label={ts("break")}
            value={v.breakMinutes}
            onChange={(e) => set({ breakMinutes: e.target.value })}
          />
        </div>
      </div>

      {live.error ? (
        <ErrorState error={live.error} />
      ) : live.check ? (
        <>
          <CheckResult check={live.check} jobs={jobs.data} />
          <div className="flex flex-wrap gap-2">
            {!live.check.overlaps.length &&
            live.check.maxSafeMinutes > 0 &&
            live.check.proposedMinutes > live.check.maxSafeMinutes ? (
              <Button
                variant="secondary"
                onClick={() =>
                  set({ end: addMinutesToTime(v.start, live.check!.maxSafeMinutes + breakMinutes) })
                }
              >
                <Wand2 className="size-4" aria-hidden="true" />
                {t("useMaxSafe")}
              </Button>
            ) : null}
            {!live.check.overlaps.length && live.check.safe ? (
              <Button onClick={() => onAdd(v)}>
                <Plus className="size-4" aria-hidden="true" />
                {t("addThis")}
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <div role="status" aria-live="polite">
          <span className="sr-only">{t("checking")}</span>
          <Skeleton className="h-40" />
        </div>
      )}
    </div>
  );
}
