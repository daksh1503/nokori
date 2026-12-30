"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import {
  AnswerDetails,
  AnswerLine,
  AnswerReason,
  AnswerVoice,
  Offers,
  useTimes,
} from "@/components/check-result";
import { BreakCups } from "@/components/check/break-cups";
import { HANDED_OVER_MS, type Adding } from "@/components/check/check-scene";
import { CheckShop, CheckStage } from "@/components/check/check-stage";
import { JobStep } from "@/components/check/job-step";
import { NotSaved, type Refusal } from "@/components/check/not-saved";
import { questionOf, type Question } from "@/components/check/question";
import { useAnswer, useAnswerWords, type Answer } from "@/components/check/use-answer";
import { useNow } from "@/components/check/use-now";
import { useShiftForm } from "@/components/check/use-shift-form";
import { WhenFields, type WhenValues } from "@/components/check/when-fields";
import type { ShiftFormValues } from "@/components/shift-form";
import { TownLink } from "@/components/town/town";
import { TownText } from "@/components/town/town-text";
import { Button, buttonClass } from "@/components/ui/button";
import { useFormat } from "@/lib/format";
import { canMove } from "@/lib/movement";

export type CheckValues = WhenValues;

type Handlers = {
  onClose: () => void;
  /**
   * Saves the shift, waits for `showIt`, and closes the check. When it was not
   * saved, the check stays open with `refusal`. Ends when either has happened.
   */
  onAdd: (values: ShiftFormValues, showIt: () => Promise<void>) => Promise<void>;
};

/** "Can I take this shift?": the answer first, then the day and the times, then the job. */
export function CheckSheet({
  initial,
  refusal,
  onClose,
  onAdd,
}: {
  initial: CheckValues | null;
  /** Why the shift could not be added. */
  refusal?: Refusal;
} & Handlers) {
  const t = useTranslations("Check");
  return (
    <CheckStage
      open={initial !== null}
      onClose={onClose}
      title={t("title")}
      description={t("description")}
    >
      {initial ? (
        <CheckForm initial={initial} refusal={refusal} onAdd={onAdd} onClose={onClose} />
      ) : null}
    </CheckStage>
  );
}

const handedOver = () =>
  new Promise<void>((done) => setTimeout(done, canMove() ? HANDED_OVER_MS : 0));

function CheckForm({
  initial,
  refusal,
  onAdd,
  onClose,
}: {
  initial: CheckValues;
  refusal?: Refusal;
} & Handlers) {
  const t = useTranslations("Check");
  const f = useFormat();
  const times = useTimes();
  const now = useNow();
  const form = useShiftForm({
    given: { ...initial, jobId: "", branchId: "", note: "" },
    isReturned: false,
    now,
  });
  const { values } = form;
  // Times that nobody chose are no question yet: a "yes" to them could be taken for an answer.
  const [isAsked, setIsAsked] = useState(false);
  const question = questionOf(values);
  // While the shift is being added, the answer it was added on stays, and nothing is
  // asked: the shift would be in its own way.
  const [adding, setAdding] = useState<{ phase: Adding; answer: Answer } | null>(null);
  const live = useAnswer({ purpose: "ask", question, isAsked: isAsked && !adding });
  const answer = adding?.answer ?? live;
  const words = useAnswerWords(answer, question);
  const reason = useRef<HTMLDivElement>(null);
  const { kind } = answer;

  const canAdd = kind === "yes" || kind === "risky";
  const [asksJob, setAsksJob] = useState(false);
  if (asksJob && !canAdd && kind !== "checking") setAsksJob(false);

  const [oldRefusal, setOldRefusal] = useState(refusal);
  const isRefused = refusal !== undefined && refusal !== oldRefusal && !adding;

  const change = (patch: Partial<CheckValues>) => {
    setIsAsked(true);
    setAsksJob(false);
    setOldRefusal(refusal);
    form.change(patch);
  };
  // The key that was pressed goes away with the old answer, so the focus moves to the new one.
  const use = ({ date, end }: Partial<Question>) => {
    change({ ...(date ? { date } : {}), ...(end ? { end } : {}) });
    reason.current?.focus();
  };

  const add = async () => {
    if (adding) return;
    setOldRefusal(refusal);
    setAdding({ phase: "saving", answer });
    await onAdd(values, () => {
      setAdding({ phase: "saved", answer });
      return handedOver();
    });
    setAdding(null);
  };
  // With one job and one branch nothing is missing. "Risky" always takes a second step.
  const isAllKnown =
    kind === "yes" &&
    !form.isLoading &&
    !form.isLoadingBranches &&
    !form.retryBranches &&
    form.jobs.length === 1 &&
    form.branches.length < 2;
  const goOn = () => (isAllKnown ? void add() : setAsksJob(true));

  const breakMinutes = question.breakMinutes || 0;
  return (
    <CheckShop
      title={t("title")}
      kind={kind}
      words={words}
      adding={adding?.phase ?? null}
      line={<AnswerLine kind={kind} words={words} />}
      asked={
        values.date ? (
          <span className="flex flex-wrap gap-x-2 font-bold">
            <span className="whitespace-nowrap">{f.date(values.date, "weekday")}</span>
            {kind === "unfinished" ? null : (
              <span className="whitespace-nowrap">{times(question)}</span>
            )}
          </span>
        ) : null
      }
      top={
        <>
          {isRefused ? <NotSaved refusal={refusal} jobs={form.allJobs} /> : null}
          <div
            ref={reason}
            tabIndex={-1}
            className={`flex flex-col justify-between gap-2 ${asksJob ? "" : "min-h-[8.75rem]"}`}
          >
            <AnswerReason answer={answer} words={words} jobs={form.allJobs} />
            <div className="flex min-h-15 flex-wrap items-stretch gap-1">
              {asksJob ? (
                <WhichJob
                  asked={t("asked", {
                    date: f.date(values.date, "weekday"),
                    times: times(question),
                    hasBreak: breakMinutes ? "yes" : "no",
                    time: f.duration(breakMinutes),
                  })}
                />
              ) : kind === "unasked" ? (
                <Button className="flex-1" onClick={() => use({})}>
                  {t("ask")}
                </Button>
              ) : kind === "yes" ? (
                <Button className="flex-1" busy={adding ? t("adding") : undefined} onClick={goOn}>
                  {t("addThis")}
                </Button>
              ) : kind === "permit" ? (
                <TownLink
                  href="/settings#permit"
                  onClick={onClose}
                  className={buttonClass("primary", "md", "flex-1")}
                >
                  {t("permitAction")}
                </TownLink>
              ) : (
                <Offers answer={answer} question={question} onChange={use} />
              )}
            </div>
          </div>
          <AnswerVoice words={words} isReady={kind !== "checking" || !!answer.isSlow} />
        </>
      }
      instead={
        asksJob ? (
          <JobStep
            form={form}
            isRisky={kind === "risky"}
            isReady={canAdd && !form.isLoadingBranches}
            isAdding={adding !== null}
            onAdd={() => void add()}
            onBack={() => {
              setAsksJob(false);
              reason.current?.focus();
            }}
            onLeave={onClose}
          />
        ) : null
      }
    >
      {/* The shift that is being saved is the one on the screen. */}
      <fieldset disabled={adding !== null} className="contents">
        <WhenFields values={values} today={now.date} onChange={change} />
        <BreakCups
          value={values.breakMinutes}
          onChange={(breakMinutes) => change({ breakMinutes })}
        />
        <AnswerDetails answer={answer} question={question} />
        {kind === "risky" ? (
          <Button variant="secondary" onClick={goOn}>
            {t("addRisky")}
          </Button>
        ) : null}
      </fieldset>
    </CheckShop>
  );
}

/** What is asked now, about which shift. The key that led here is gone, so the focus is here. */
function WhichJob({ asked }: { asked: string }) {
  const t = useTranslations("Check");
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div ref={heading} tabIndex={-1} className="flex flex-col justify-end">
      <TownText as="p">{t("whichJob")}</TownText>
      <p className="font-bold">{asked}</p>
    </div>
  );
}
