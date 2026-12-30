"use client";

import { useTranslations } from "next-intl";

import { Refused, SavedNote } from "@/components/settings/box-parts";
import type { PermitStatus } from "@/lib/api";

import { Choices } from "./choices";
import type { Answer } from "./use-answer";

/** Step 1. Nothing is picked for the student: without a permit no hours are allowed. */
export function PermitStep({
  value,
  answer,
  isMissing,
  onPick,
}: {
  value: PermitStatus | null;
  answer: Answer<PermitStatus>;
  /** "Next" was pressed without an answer. */
  isMissing: boolean;
  onPick: (value: PermitStatus) => void;
}) {
  const t = useTranslations("Onboarding");
  return (
    <>
      <p>
        {t.rich("permitBody", {
          ja: (word) => (
            <span lang="ja" className="whitespace-nowrap">
              {word}
            </span>
          ),
        })}
      </p>
      <Choices
        label={t("permitTitle")}
        value={value}
        onChange={onPick}
        options={[
          { value: "comprehensive", label: t("permitYes"), hint: t("permitYesHint") },
          { value: "none", label: t("permitNo"), hint: t("permitNoHint") },
        ]}
      />
      {/* One place for all that is said about the answer, so the keys below never move. */}
      <div className="flex min-h-[2lh] flex-col justify-center">
        <Refused>{isMissing ? t("permitMissing") : answer.refused}</Refused>
        <SavedNote show={answer.saved} />
        {value === null && !isMissing ? <p>{t("permitSkip")}</p> : null}
      </div>
    </>
  );
}
