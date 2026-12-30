"use client";

import { useTranslations } from "next-intl";
import type { Ref } from "react";

import { Sign } from "@/components/ui/panel";
import type { Bento } from "@/lib/pixel/bento";

const dots = (n: number) => `calc(var(--u) * ${n})`;

/**
 * The lunch box as a button. The drawing is on the canvas behind it; the words
 * on its front wall say how much is used, of which limit, on which days. They
 * may grow downwards over the bench, never upwards over the rice.
 */
export function LunchBox({
  lunchRef,
  bento,
  used,
  isOpen,
  panelId,
  onToggle,
}: {
  lunchRef: Ref<HTMLButtonElement>;
  bento: Bento;
  /** What the box says; null while nothing is known. */
  used: string | null;
  isOpen: boolean;
  panelId: string;
  onToggle: () => void;
}) {
  const t = useTranslations("Home");
  return (
    <button
      ref={lunchRef}
      type="button"
      disabled={used === null}
      aria-expanded={isOpen}
      aria-controls={panelId}
      onClick={onToggle}
      className="mx-auto block max-w-full shrink-0 cursor-pointer touch-manipulation self-start text-start min-[1000px]:mx-0"
      style={{
        width: dots(bento.w),
        minHeight: dots(bento.h - 2),
        paddingTop: dots(bento.insideHeight + 1),
        paddingInline: dots(3),
      }}
    >
      {used === null ? (
        <span className="sr-only">{t("boxClosed")}</span>
      ) : (
        <span className="flex items-center gap-1">
          <span className="plate min-w-0 flex-1 px-1 py-0 text-label font-bold text-pretty min-[1000px]:text-tight">
            {used}
          </span>
          <Sign tone="picked" aria-hidden="true" className="text-lead">
            {t("boxMark")}
          </Sign>
          <span className="sr-only">{t("boxQuestion")}</span>
        </span>
      )}
    </button>
  );
}
