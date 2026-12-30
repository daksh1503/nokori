"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import {
  answerTone,
  AnswerReason,
  AnswerVoice,
  hasOffers,
  Offers,
} from "@/components/check-result";
import { PixelIcon } from "@/components/pixel-icon";
import type { ShiftFormValues } from "@/components/shift-form";
import { Sprite } from "@/components/town/sprite";
import { TownText } from "@/components/town/town-text";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { Plate } from "@/components/ui/panel";
import type { Job, Shift } from "@/lib/api";
import { riceSprites } from "@/lib/pixel/bento";
import { futonSprites } from "@/lib/pixel/things";

import type { Question } from "./question";
import type { Answer, AnswerKind, AnswerWords } from "./use-answer";

/** The words on the key that saves, by answer. An overlap can never be saved. */
const SAVE_WORDS = {
  yes: { add: "add", save: "save" },
  no: { add: "addAnyway", save: "saveAnyway" },
  risky: { add: "addRisky", save: "saveRisky" },
  long: { add: "addPlain", save: "savePlain" },
  permit: { add: "addPlain", save: "savePlain" },
  record: { add: "addRecord", save: "save" },
  failed: { add: "addUnchecked", save: "saveUnchecked" },
} as const;

type Savable = keyof typeof SAVE_WORDS;
export const isSavable = (kind: AnswerKind): kind is Savable => kind in SAVE_WORDS;

/** The answer to the shift in the form, what to do next, and the key that saves. */
export function AnswerCard({
  answer,
  words,
  question,
  jobs,
  editing,
  isSame,
  canSave,
  formId,
  onChange,
  onDelete,
}: {
  answer: Answer;
  words: AnswerWords;
  question: Question;
  jobs?: Job[];
  /** The shift that is being changed. */
  editing?: Shift;
  /** The day and the times are still the ones that are saved. */
  isSame: boolean;
  canSave: boolean;
  formId: string;
  onChange: (patch: Partial<ShiftFormValues>) => void;
  onDelete: (shift: Shift) => void;
}) {
  const t = useTranslations("Shift");
  const [removing, setRemoving] = useState<"asked" | "kept" | null>(null);
  const reason = useRef<HTMLDivElement>(null);
  const { kind } = answer;
  // While the next answer is on its way, the card keeps the height of the last one.
  const [isTall, setIsTall] = useState(false);
  if (kind !== "checking" && hasOffers(answer) !== isTall) setIsTall(!isTall);

  const use = ({ date, end }: Partial<Question>) => {
    onChange({ ...(date ? { date } : {}), ...(end ? { end } : {}) });
    reason.current?.focus();
  };

  if (removing === "asked" && editing)
    return (
      <Plate className="w-full">
        <Confirm
          title={t("removeTitle")}
          yes={t("remove")}
          no={t("keep")}
          onYes={() => onDelete(editing)}
          onNo={() => setRemoving("kept")}
        >
          <p>{t("removeBody")}</p>
        </Confirm>
      </Plate>
    );

  const saveWords = SAVE_WORDS[!isSame && isSavable(kind) ? kind : "yes"];
  const isPlain = isSame || kind === "yes" || kind === "record" || !canSave;
  return (
    <Plate className="flex w-full flex-col gap-1">
      <div ref={reason} tabIndex={-1} className="flex min-h-24 flex-col">
        <AnswerWord kind={kind} words={words} />
        <div className="text-tight">
          <AnswerReason answer={answer} words={words} jobs={jobs} hasWord={false} />
          {kind === "overlap" ? <p>{t("overlapFix")}</p> : null}
          {kind === "failed" ? <p>{t(isSame ? "sameTimes" : "unchecked")}</p> : null}
        </div>
      </div>
      <AnswerVoice words={words} isReady={kind !== "checking" || !!answer.isSlow} />
      <div
        className={`flex flex-wrap items-stretch gap-1 ${isTall ? "min-h-[6.25rem] sm:min-h-0" : ""}`}
      >
        <Offers answer={answer} question={question} isMain={!isSame} onChange={use} />
        {editing ? (
          <Button
            variant="ghost"
            autoFocus={removing === "kept"}
            onClick={() => setRemoving("asked")}
          >
            <PixelIcon name="trash" />
            {t("remove")}
          </Button>
        ) : null}
        <Button
          type="submit"
          form={formId}
          variant={isPlain ? "primary" : "secondary"}
          disabled={!canSave}
          className="min-w-36 flex-1"
        >
          {t(saveWords[editing ? "save" : "add"])}
        </Button>
      </div>
    </Plate>
  );
}

const nap = () => futonSprites().nap;
const rice = () => riceSprites().balls[0]!;

/** The answer in one word: with a rice ball for a yes, and the Big Futon for days over the limit. */
function AnswerWord({ kind, words }: { kind: AnswerKind; words: AnswerWords }) {
  const pic = kind === "no" ? nap : kind === "yes" ? rice : null;
  return (
    <div className="flex min-h-[calc(var(--u)*17)] flex-wrap items-center gap-x-3">
      <TownText size="big" className={answerTone[kind]}>
        {words.word}
      </TownText>
      {words.ja ? <span lang="ja">{words.ja}</span> : null}
      {pic ? <Sprite pic={pic} lit className="ml-auto" /> : null}
    </div>
  );
}
