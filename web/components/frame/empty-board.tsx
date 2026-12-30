"use client";

import { useTranslations } from "next-intl";

import { Sprite } from "@/components/town/sprite";
import { TownLink } from "@/components/town/town";
import { TownText } from "@/components/town/town-text";
import { buttonClass } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import type { DateString } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { pencilSprite } from "@/lib/pixel/extra";
import { catSprites } from "@/lib/pixel/sprites";

import { Pin } from "./shift-slip";

const cat = () => catSprites().sit[0]!;

/** Where pins were left in the cork, with nothing under them. */
const PINS = [
  "top-[12%] left-[8%]",
  "top-[34%] left-[62%]",
  "top-[8%] left-[84%]",
  "top-[58%] left-[30%]",
];

/** Nothing is pinned up: why, and what comes first. The cat waits for the first slip. */
export function EmptyBoard({
  noJobs,
  until,
}: {
  noJobs: boolean;
  /** There are shifts, but only after this day. */
  until: DateString | null;
}) {
  const t = useTranslations("Board");
  const ts = useTranslations("Shift");
  const f = useFormat();
  return (
    <>
      <Plate className="flex w-full flex-col items-start gap-1 py-2!">
        {noJobs ? (
          <>
            <TownText as="p">{ts("noJobsTitle")}</TownText>
            <p>{ts("noJobsBody")}</p>
            <TownLink href="/settings#jobs" className={buttonClass("primary", "md", "mt-1")}>
              {ts("noJobsAction")}
            </TownLink>
          </>
        ) : until ? (
          <TownText as="p">{t("emptyUntil", { date: f.date(until) })}</TownText>
        ) : (
          <>
            <TownText as="p">{t("empty")}</TownText>
            <p lang="ja">{t("emptyJa")}</p>
            <p>{t("emptyBody")}</p>
          </>
        )}
      </Plate>
      <div aria-hidden="true" className="relative min-h-[calc(var(--u)*44)] flex-1">
        {PINS.map((at) => (
          <Pin key={at} className={at} />
        ))}
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 pr-[calc(var(--u)*6)]">
          <Sprite pic={pencilSprite} lit className="ml-auto" />
          <Sprite pic={cat} lit flip />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="-mt-3 h-[calc(var(--u)*4)] shrink-0 border-(length:--u) border-line bg-(--key)"
      />
    </>
  );
}
