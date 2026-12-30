"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";

import type { Question } from "./use-ways-on";

/** The last row of a step. Skip is offered while there is nothing to go on with. */
export function StepNav({
  onNext,
  onSkip,
  isLast,
  isBusy,
  formOpen,
}: {
  onNext?: () => void;
  onSkip?: () => void;
  isLast: boolean;
  isBusy: boolean;
  /** The form's own "Save" is the main action now. */
  formOpen: boolean;
}) {
  const t = useTranslations("Onboarding");
  const tc = useTranslations("Common");
  return (
    <div className="flex flex-wrap justify-end gap-2 border-t-2 border-line pt-3">
      {onSkip ? (
        <Button variant="ghost" onClick={onSkip}>
          {tc("skip")}
        </Button>
      ) : null}
      {onNext ? (
        <Button
          variant={formOpen ? "secondary" : "primary"}
          busy={isBusy ? tc("saving") : undefined}
          onClick={onNext}
        >
          {isLast ? t("finish") : tc("next")}
        </Button>
      ) : null}
    </div>
  );
}

/** Stands in place of the last row while something typed would be left behind. */
export function LeaveQuestion({
  question,
  onStay,
}: {
  question: Question;
  /** With the step that has the form. */
  onStay: (step: number) => void;
}) {
  const t = useTranslations("Onboarding");
  const { of, at, isLeaving, goOn } = question;
  return (
    <Confirm
      key={of}
      title={t("unsavedTitle")}
      yes={t("unsavedGo")}
      no={of === at ? t("unsavedStay") : t("unsavedStep", { step: of })}
      danger={false}
      onNo={() => onStay(of)}
      onYes={goOn}
    >
      <p>{isLeaving ? t("unsavedLeave", { step: of }) : t("unsavedBody")}</p>
    </Confirm>
  );
}
