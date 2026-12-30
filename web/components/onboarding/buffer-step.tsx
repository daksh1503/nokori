"use client";

import { useTranslations } from "next-intl";

import { Refused, SavedNote } from "@/components/settings/box-parts";
import { Segmented } from "@/components/ui/segmented";
import { ErrorState, Loading } from "@/components/ui/states";
import type { LimitSettings } from "@/lib/api";
import { useFormat } from "@/lib/format";
import type { QueryResult } from "@/lib/query";

import type { Answer } from "./use-answer";

const USUAL_BUFFERS = [30, 60, 90, 120];

/** The usual buffers the API accepts, and the one that is set now. */
export const buffersFor = (least: number, now: number): number[] =>
  [...new Set([...USUAL_BUFFERS, now])].filter((m) => m >= least).sort((a, b) => a - b);

/** Step 4: the time that stays free. */
export function BufferStep({
  limits: { data: limits, error, refetch },
  answer,
}: {
  limits: QueryResult<LimitSettings>;
  answer: Answer<number>;
}) {
  const t = useTranslations("Onboarding");
  const ts = useTranslations("Settings");
  const f = useFormat();
  return (
    <>
      <p>{ts("bufferBody")}</p>
      {limits ? (
        <Segmented
          label={t("bufferPick")}
          value={String(answer.picked ?? limits.safetyBufferMinutes)}
          onChange={(v) => answer.pick(Number(v))}
          options={buffersFor(limits.minSafetyBufferMinutes, limits.safetyBufferMinutes).map(
            (m) => ({ value: String(m), label: f.duration(m) }),
          )}
        />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <Loading />
      )}
      <p>{t("changeLater")}</p>
      <div className="flex min-h-[1lh] flex-col justify-center">
        <Refused>{answer.refused}</Refused>
        <SavedNote show={answer.saved} />
      </div>
    </>
  );
}
