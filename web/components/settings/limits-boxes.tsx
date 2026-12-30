"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { FieldWrap, describedBy } from "@/components/ui/field";
import { Confirm } from "@/components/ui/confirm";
import { Slip, SlipButton } from "@/components/ui/panel";
import type { LimitMode, LimitSettings } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useApi, useCache } from "@/lib/query";

import { Refused, SaveRow, SavedNote, SettingBox, goToProblem } from "./box-parts";
import { jarFor } from "./room-scene";
import { TodayAnswer } from "./today-answer";
import { usePickedFocus } from "./use-picked-focus";
import { useSaving } from "./use-saving";

type Props = { limits: LimitSettings; onClose: () => void };

/** Sends all limit settings with one part changed; the hours everywhere follow. */
function useChangeLimits(limits: LimitSettings) {
  const api = useApi();
  const cache = useCache();
  return async (patch: Partial<Pick<LimitSettings, "mode" | "safetyBufferMinutes">>) => {
    const saved = await api.updateLimits({
      mode: limits.mode,
      classWindowCapMinutes: limits.classWindowCapMinutes,
      vacationWindowCapMinutes: limits.vacationWindowCapMinutes,
      vacationDailyCapMinutes: limits.vacationDailyCapMinutes,
      safetyBufferMinutes: limits.safetyBufferMinutes,
      ...patch,
    });
    cache.update<LimitSettings>("limits", () => saved);
    cache.invalidate("limits", "status", "calendar");
  };
}

/** The amounts of the law: to read, not to change. */
function LawFacts({ limits }: { limits: LimitSettings }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const facts = [
    { amount: limits.classWindowCapMinutes, words: t("lawClass") },
    { amount: limits.vacationWindowCapMinutes, words: t("lawVacation") },
    { amount: limits.vacationDailyCapMinutes, words: t("lawDay") },
  ];
  return (
    <Slip className="mt-2">
      <dl className="flex flex-col gap-2 py-1">
        {facts.map((x) => (
          <div key={x.words} className="flex items-baseline gap-3">
            <dt className="order-2 min-w-0 flex-1">{x.words}</dt>
            <dd className="order-1 w-11 shrink-0 text-lead font-bold">{f.duration(x.amount)}</dd>
          </div>
        ))}
      </dl>
    </Slip>
  );
}

export function LawBox({ limits, onClose }: Props) {
  const t = useTranslations("Settings");
  return (
    <SettingBox title={t("lawTitle")} description={t("lawBody")} onClose={onClose}>
      <LawFacts limits={limits} />
      <p>{t("lawFixed")}</p>
    </SettingBox>
  );
}

/** Safe or Standard. Standard asks for the university's word first. */
export function LimitsBox({ limits, onClose }: Props) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const f = useFormat();
  const change = useChangeLimits(limits);
  const saving = useSaving();
  const { box, focusPicked } = usePickedFocus<HTMLDivElement>();
  const [asking, setAsking] = useState(false);
  const amounts = {
    class: f.duration(limits.classWindowCapMinutes),
    vacation: f.duration(limits.vacationWindowCapMinutes),
  };
  const stopAsking = () => {
    setAsking(false);
    focusPicked();
  };
  const pick = async (mode: LimitMode) => {
    if (!saving.busy) await saving.run(() => change({ mode }));
    stopAsking();
  };
  const choose = (mode: LimitMode) => {
    saving.touch();
    if (mode === limits.mode) setAsking(false);
    else if (mode === "standard") setAsking(true);
    else void pick(mode);
  };
  const choices = [
    {
      mode: "safe",
      name: t("modeSafe"),
      note: t("modeSafeNote"),
      body: t("modeSafeBody", amounts),
    },
    {
      mode: "standard",
      name: t("modeStandard"),
      note: t("modeStandardNote"),
      body: t("modeStandardBody", amounts),
    },
  ] as const;
  return (
    <SettingBox title={t("modeTitle")} description={t("modeHint")} onClose={onClose}>
      <div ref={box} className="flex flex-col gap-2">
        {choices.map((c) => (
          <SlipButton
            className="pb-5!"
            key={c.mode}
            icon={limits.mode === c.mode ? "check" : null}
            aria-pressed={limits.mode === c.mode}
            onClick={() => choose(c.mode)}
          >
            <span className="flex flex-wrap items-baseline gap-x-2 text-lead font-bold">
              {c.name}
              <span className="text-tight">{c.note}</span>
            </span>
            <span className="block">{c.body}</span>
          </SlipButton>
        ))}
      </div>
      {asking ? (
        <Confirm
          title={t("standardAsk")}
          yes={t("standardYes")}
          no={t("standardNo")}
          danger={false}
          busy={saving.busy ? tc("saving") : undefined}
          onYes={() => void pick("standard")}
          onNo={stopAsking}
        >
          <p>{t("standardBody")}</p>
        </Confirm>
      ) : null}
      <SavedNote show={saving.saved} />
      <Refused>{saving.elsewhere()}</Refused>
      <TodayAnswer title={asking ? t("todaySavedMode") : undefined} />
      <div>
        <p className="font-bold">{t("lawTitle")}</p>
        <p>{t("lawFixed")}</p>
        <LawFacts limits={limits} />
      </div>
    </SettingBox>
  );
}

const STEP = 30;

/** What the API takes: at least `least`, and less than `under`. */
export type BufferRange = { least: number; under: number };

/** The next half hour up or down that the API takes; the same number when there is none. */
export function stepBuffer(minutes: number, by: 1 | -1, { least, under }: BufferRange): number {
  const next =
    by > 0 ? (Math.floor(minutes / STEP) + 1) * STEP : (Math.ceil(minutes / STEP) - 1) * STEP;
  if (by > 0 && next >= under) return minutes;
  return Math.max(least, next);
}

type BufferFault = "bufferUnread" | "bufferTooSmall" | "bufferTooBig";

/** The sentence for a number the API would refuse. */
export function bufferFault(
  minutes: number | null,
  { least, under }: BufferRange,
): BufferFault | null {
  if (minutes === null) return "bufferUnread";
  if (minutes < least) return "bufferTooSmall";
  return minutes >= under ? "bufferTooBig" : null;
}

/** The plum jar: how much time stays free in case a shift runs late. */
export function BufferBox({ limits, onClose }: Props) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const id = useId();
  const change = useChangeLimits(limits);
  const saving = useSaving();
  const [text, setText] = useState(String(limits.safetyBufferMinutes));
  const range = {
    least: limits.minSafetyBufferMinutes,
    under: Math.min(
      limits.classWindowCapMinutes,
      limits.vacationWindowCapMinutes,
      limits.vacationDailyCapMinutes,
    ),
  };
  const ends = { least: f.duration(range.least), under: f.duration(range.under) };
  const minutes = /^\d{1,5}$/.test(text.trim()) ? Number(text) : null;
  const unsaved = minutes !== limits.safetyBufferMinutes;
  const [tried, setTried] = useState(false);
  const fault = tried ? bufferFault(minutes, range) : null;
  const error = fault ? t(fault, ends) : saving.at("limits") ? t("bufferRefused", ends) : undefined;
  const hint = t("bufferHint", ends);

  const type = (next: string) => {
    saving.touch();
    setTried(false);
    setText(next);
  };
  const next = (by: 1 | -1) => stepBuffer(minutes ?? limits.safetyBufferMinutes, by, range);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setTried(true);
    if (minutes === null || bufferFault(minutes, range)) return goToProblem(form);
    if (!(await saving.run(() => change({ safetyBufferMinutes: minutes })))) goToProblem(form);
  };

  return (
    <SettingBox
      title={t("bufferTitle")}
      description={t("bufferBody")}
      unsaved={unsaved}
      onClose={onClose}
    >
      <form onSubmit={save} noValidate className="flex flex-col gap-3">
        <div className="flex items-end gap-3">
          <Sprite pic={jarFor(minutes)} lit />
          <p className="text-lead font-bold" aria-live="polite">
            {minutes === null ? null : f.duration(minutes)}
          </p>
        </div>
        <FieldWrap id={id} label={t("bufferMinutes")} hint={hint} error={error}>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn w-12 shrink-0 !px-0"
              aria-label={t("bufferLess")}
              disabled={next(-1) === minutes}
              onClick={() => type(String(next(-1)))}
            >
              <PixelIcon name="minus" />
            </button>
            <input
              id={id}
              className="field min-w-0 flex-1 text-center text-lead font-bold"
              inputMode="numeric"
              autoComplete="off"
              maxLength={5}
              value={text}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy(id, hint, error)}
              onChange={(e) => type(e.target.value)}
            />
            <button
              type="button"
              className="btn w-12 shrink-0 !px-0"
              aria-label={t("bufferMore")}
              disabled={next(1) === minutes}
              onClick={() => type(String(next(1)))}
            >
              <PixelIcon name="plus" />
            </button>
          </div>
        </FieldWrap>
        <Refused>{saving.elsewhere("limits")}</Refused>
        <SaveRow saved={saving.saved && !unsaved} busy={saving.busy} />
      </form>
      <p>{t("changesHours")}</p>
      <TodayAnswer
        title={
          unsaved
            ? t("todaySavedBuffer", { time: f.duration(limits.safetyBufferMinutes) })
            : undefined
        }
      />
    </SettingBox>
  );
}
