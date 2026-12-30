"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Sprite } from "@/components/town/sprite";
import { Button } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import type { Job } from "@/lib/api";
import { kerbSwatch, plotSwatch } from "@/lib/pixel/map";
import { parkPic } from "@/lib/pixel/park";
import { NEUTRAL_JOB, type Pic, once } from "@/lib/pixel/px";
import { shopPic } from "@/lib/pixel/shop";
import { futonSprites } from "@/lib/pixel/things";

import { JobLetter, LetterChip } from "./job-letter";

const shop = (open: boolean) => () =>
  shopPic({ color: NEUTRAL_JOB, letter: "A", open, size: "tiny" });
const PICTURES = {
  keySign: once(() => plotSwatch("sign")),
  keySnow: once(() => plotSwatch("snow")),
  keyVacation: once(() => plotSwatch("flowers")),
  keyPast: once(() => plotSwatch("past")),
  keyShop: once(shop(true)),
  keyShutter: once(shop(false)),
  keyFuton: () => futonSprites().nap,
  keyFrame: once(kerbSwatch),
} satisfies Record<string, () => Pic>;

const ROWS = Object.keys(PICTURES) as (keyof typeof PICTURES)[];

/** What each thing on the map means, once and in words. */
function MapKey({ jobs }: { jobs: Job[] }) {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2 text-tight">
        {ROWS.map((name) => (
          <li key={name} className="flex items-center gap-3">
            <span className="flex w-16 shrink-0 justify-center [--u:2px]">
              <Sprite pic={PICTURES[name]} lit />
            </span>
            <span className="min-w-0">{t(name)}</span>
          </li>
        ))}
        <li className="flex items-center gap-3">
          <span aria-hidden="true" className="flex w-16 shrink-0 justify-center">
            <span className="flex items-center gap-0.5 border border-line bg-ink px-0.5 text-label leading-[14px] font-bold text-paper">
              <LetterChip color={NEUTRAL_JOB} letter="A" />
              {t("until", { end: 3 })}
            </span>
          </span>
          <span className="min-w-0">{t("keyNightEnd")}</span>
        </li>
      </ul>
      <p className="text-tight">{tf("share")}</p>
      <JobLetters jobs={jobs} />
    </div>
  );
}

/** Opens the key in a sheet: words in the text box, for phones. */
export function KeyButton({ jobs, className = "" }: { jobs: Job[]; className?: string }) {
  const t = useTranslations("Calendar");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        className={`!px-0 text-tight ${className}`}
        onClick={() => setOpen(true)}
      >
        {t("keyTitle")}
      </Button>
      <KeySheet jobs={jobs} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** The same key as a guide board in the park beside the map, on wide screens. */
export function GuideBoard({ jobs }: { jobs: Job[] }) {
  const t = useTranslations("Calendar");
  const [open, setOpen] = useState(false);
  return (
    <div className="hidden justify-center min-[1000px]:flex">
      <button
        type="button"
        className="group flex cursor-pointer flex-col items-center pt-6 [--u:2px]"
        onClick={() => setOpen(true)}
      >
        <Sprite pic={parkPic} className="group-hover:brightness-110" />
        <Plate className="-mt-4 font-bold underline underline-offset-4">{t("keyTitle")}</Plate>
      </button>
      <KeySheet jobs={jobs} open={open} onOpenChange={setOpen} />
    </div>
  );
}

function KeySheet({
  jobs,
  ...sheet
}: {
  jobs: Job[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("Calendar");
  return (
    <Sheet {...sheet} title={t("keyTitle")}>
      <MapKey jobs={jobs} />
    </Sheet>
  );
}

/** The letters on the shops with the full names of the jobs. */
export function JobLetters({ jobs }: { jobs: Job[] }) {
  const t = useTranslations("Calendar");
  if (!jobs.length) return null;
  return (
    <ul aria-label={t("jobs")} className="flex flex-wrap gap-x-4 gap-y-1 text-tight">
      {jobs.map((j) => (
        <li key={j.id} className="min-w-0">
          <JobLetter color={j.color} name={j.name} />
        </li>
      ))}
    </ul>
  );
}

/** More jobs than this would push the map away on a phone. */
export const LETTERS_IN_BOX = 3;

/** The letters of the jobs in a text box; on phones many of them are one tap away, in the key. */
export function LettersOrKey({ jobs }: { jobs: Job[] }) {
  const many = jobs.length > LETTERS_IN_BOX;
  return (
    <>
      <div className={many ? "hidden min-[1000px]:block" : ""}>
        <JobLetters jobs={jobs} />
      </div>
      {many ? <KeyButton jobs={jobs} className="self-start min-[1000px]:hidden" /> : null}
    </>
  );
}
