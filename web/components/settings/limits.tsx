"use client";

import { Lock, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { ErrorState, Loading } from "@/components/ui/states";
import type { LimitMode, LimitSettings } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useApi, useCache, useQuery } from "@/lib/query";

import { BufferControl } from "./buffer-control";
import { ModePicture } from "./mode-picture";
import { useSaveFields } from "./saving";
import { Ghost, Section } from "./section";

/** The API replaces all the limits at once; the page changes one at a time. */
function useSaveLimits() {
  const api = useApi();
  const cache = useCache();
  const send = useCallback(
    (l: LimitSettings) =>
      api.updateLimits({
        mode: l.mode,
        classWindowCapMinutes: l.classWindowCapMinutes,
        vacationWindowCapMinutes: l.vacationWindowCapMinutes,
        vacationDailyCapMinutes: l.vacationDailyCapMinutes,
        safetyBufferMinutes: l.safetyBufferMinutes,
      }),
    [api],
  );
  const [state, save] = useSaveFields<LimitSettings>("limits", send);
  const change = useCallback(
    async (patch: Partial<LimitSettings>) => {
      // Hours left, statuses and warnings all follow from the limits.
      if (await save(patch)) cache.invalidate("status", "calendar");
    },
    [cache, save],
  );
  return [state, change] as const;
}

export function LimitsSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const limits = useQuery("limits", (a) => a.getLimits());
  const [state, change] = useSaveLimits();
  const l = limits.data;
  return (
    <Section id="limits" title={title} sub={t("limitsBody")} state={state}>
      {l ? (
        <div className="grid grid-cols-1 gap-4 lg:gap-5">
          <ModeChoice limits={l} onChange={(mode) => void change({ mode })} />
          <BufferControl
            value={l.safetyBufferMinutes}
            min={l.minSafetyBufferMinutes}
            onSave={(safetyBufferMinutes) => void change({ safetyBufferMinutes })}
          />
          <LegalCaps limits={l} />
        </div>
      ) : limits.error ? (
        <ErrorState error={limits.error} onRetry={limits.refetch} />
      ) : (
        <LimitsGhost />
      )}
    </Section>
  );
}

/** Only for its size: these values are never shown. */
const SHAPE: LimitSettings = {
  mode: "safe",
  classWindowCapMinutes: 0,
  vacationWindowCapMinutes: 0,
  vacationDailyCapMinutes: 0,
  safetyBufferMinutes: 60,
  minSafetyBufferMinutes: 30,
};

function LimitsGhost() {
  const nothing = () => undefined;
  return (
    <Loading>
      <div className="grid grid-cols-1 gap-4 lg:gap-5">
        <Ghost>
          <ModeChoice limits={SHAPE} onChange={nothing} />
        </Ghost>
        <Ghost>
          <BufferControl value={60} min={30} onSave={nothing} />
        </Ghost>
        <Ghost>
          <LegalCaps limits={SHAPE} />
        </Ghost>
      </div>
    </Loading>
  );
}

function ModeChoice({
  limits: l,
  onChange,
}: {
  limits: LimitSettings;
  onChange: (mode: LimitMode) => void;
}) {
  const t = useTranslations("Settings");
  const f = useFormat();
  // Standard is a decision, not a tap: it is confirmed first.
  const [asking, setAsking] = useState(false);
  const classCap = f.duration(l.classWindowCapMinutes);
  const totalCap = f.duration(l.vacationWindowCapMinutes);
  const caps = { class: classCap, total: totalCap };

  const pick = (mode: LimitMode) => {
    if (mode === l.mode) return;
    if (mode === "standard") setAsking(true);
    else onChange(mode);
  };

  return (
    <fieldset>
      <legend className="sr-only">{t("modeLabel")}</legend>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
        {(["safe", "standard"] as const).map((mode) => {
          const checked = l.mode === mode;
          return (
            <label
              key={mode}
              className="group relative flex cursor-pointer flex-col overflow-hidden rounded-3xl bg-card shadow-card has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="limit-mode"
                value={mode}
                checked={checked}
                onChange={() => pick(mode)}
                aria-labelledby={`mode-${mode}`}
                aria-describedby={`mode-${mode}-body`}
                className="sr-only"
              />
              <ModePicture mode={mode} classCap={classCap} totalCap={totalCap} />
              <span className="flex flex-1 flex-col p-5 sm:px-6">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span
                    aria-hidden="true"
                    className={`grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors duration-150 ${checked ? "border-accent bg-accent" : "border-field group-hover:border-accent"}`}
                  >
                    <span
                      className={`size-2.5 rounded-full bg-accent-foreground transition-transform duration-200 ease-(--ease-out) ${checked ? "scale-100" : "scale-0"}`}
                    />
                  </span>
                  <span id={`mode-${mode}`} className="text-xl font-bold tracking-tight">
                    {mode === "safe" ? t("modeSafeName") : t("modeStandard")}
                  </span>
                  {mode === "safe" ? (
                    <span className="ml-auto rounded-lg bg-accent-soft px-2.5 py-1 text-sm font-bold text-accent-strong">
                      {t("modeRecommended")}
                    </span>
                  ) : null}
                </span>
                <span id={`mode-${mode}-body`} className="mt-3 block text-pretty text-muted">
                  {mode === "safe" ? t("modeSafeBody", caps) : t("modeStandardBody", caps)}
                  {mode === "standard" ? (
                    <span className="mt-3 flex gap-2 text-sm font-semibold text-caution">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {t("modeStandardWarning")}
                    </span>
                  ) : null}
                </span>
              </span>
              {/* The chosen card's edge, drawn over the picture too. */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 rounded-3xl border-3 border-accent transition-opacity duration-150 ${checked ? "opacity-100" : "opacity-0"}`}
              />
            </label>
          );
        })}
      </div>
      <Sheet
        open={asking}
        onOpenChange={setAsking}
        title={t("standardAskTitle")}
        description={t("standardAskBody", caps)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              {t("standardAskNo")}
            </Button>
            <Button
              onClick={() => {
                setAsking(false);
                onChange("standard");
              }}
            >
              {t("standardAskYes")}
            </Button>
          </>
        }
      >
        <div className="overflow-hidden rounded-2xl">
          <ModePicture mode="standard" classCap={classCap} totalCap={totalCap} />
        </div>
        <p className="mt-4 flex gap-2.5 rounded-2xl bg-caution-soft p-4 font-semibold text-caution">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          {t("modeStandardWarning")}
        </p>
      </Sheet>
    </fieldset>
  );
}

/** The caps come from the law, so they are stated, not offered as settings. */
function LegalCaps({ limits: l }: { limits: LimitSettings }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const caps = [
    [f.duration(l.classWindowCapMinutes), t("classCap")],
    [f.duration(l.vacationWindowCapMinutes), t("vacationCap")],
    [f.duration(l.vacationDailyCapMinutes), t("dailyCap")],
  ] as const;
  return (
    <div className="flex flex-wrap items-baseline gap-x-7 gap-y-3 px-1 py-2 sm:px-2">
      <p className="flex items-center gap-2 text-sm font-semibold text-muted max-sm:w-full">
        <Lock className="size-4" aria-hidden="true" />
        {t("capReadOnly")}
      </p>
      <dl className="grid w-full grid-cols-3 gap-x-3 sm:flex sm:w-auto sm:flex-wrap sm:gap-x-7 sm:gap-y-2">
        {caps.map(([value, label]) => (
          <div key={label} className="flex items-baseline gap-2 max-sm:flex-col max-sm:gap-0">
            <dt className="order-2 text-sm text-muted">{label}</dt>
            <dd className="text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
