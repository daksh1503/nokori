"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { OverlapList } from "@/components/check-result";
import { PixelIcon } from "@/components/pixel-icon";
import type { Job, ShiftConflict } from "@/lib/api";
import { isLostAnswer, useErrorWords } from "@/lib/error-words";

/** Why the last save failed. */
export type Refusal = { error: unknown; conflicts?: ShiftConflict[] };

/** The save failed: nothing is lost, and why. */
export function NotSaved({ refusal, jobs }: { refusal: Refusal; jobs?: Job[] }) {
  const t = useTranslations("Shift");
  const tc = useTranslations("Check");
  const words = useErrorWords();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  const isLost = isLostAnswer(refusal.error);
  const conflicts = refusal.conflicts ?? [];
  return (
    <div ref={box} tabIndex={-1} role="alert" className="plate">
      <p className="flex gap-2 font-bold text-status-over">
        <PixelIcon name="alert" />
        {t(isLost ? "notSure" : "notSaved")}
      </p>
      {conflicts.length ? (
        <>
          <p>{tc("overlap")}</p>
          <OverlapList overlaps={conflicts} jobs={jobs} />
          <p>{t("overlapFix")}</p>
        </>
      ) : (
        <p>{isLost ? t("notSureBody") : words(refusal.error)}</p>
      )}
    </div>
  );
}
