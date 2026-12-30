"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import {
  AnswerDetails,
  AnswerLine,
  AnswerReason,
  AnswerVoice,
  Offers,
  useTimes,
} from "@/components/check-result";
import { BreakCups } from "@/components/check/break-cups";
import { CheckShop, CheckStage } from "@/components/check/check-stage";
import { openingDay, questionOf, type Question } from "@/components/check/question";
import { useAnswer, useAnswerWords } from "@/components/check/use-answer";
import { useNow } from "@/components/check/use-now";
import { WhenFields, type WhenValues } from "@/components/check/when-fields";
import { TownLink } from "@/components/town/town";
import { Button, buttonClass } from "@/components/ui/button";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";

export type CheckValues = WhenValues;

/** "Can I take this shift?": the answer first, then the day and the times. */
export function CheckSheet({
  initial,
  onClose,
  onAdd,
}: {
  initial: CheckValues | null;
  onClose: () => void;
  onAdd: (v: CheckValues) => void;
}) {
  const t = useTranslations("Check");
  return (
    <CheckStage
      open={initial !== null}
      onClose={onClose}
      title={t("title")}
      description={t("description")}
    >
      {initial ? <CheckForm initial={initial} onAdd={onAdd} onClose={onClose} /> : null}
    </CheckStage>
  );
}

function CheckForm({
  initial,
  onAdd,
  onClose,
}: {
  initial: CheckValues;
  onAdd: (v: CheckValues) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Check");
  const f = useFormat();
  const times = useTimes();
  const now = useNow();
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const [values, setValues] = useState<CheckValues>(() => ({
    ...initial,
    date: openingDay(initial.date, initial.start, now),
  }));
  // Times that nobody chose are no question yet: a "yes" to them could be taken for an answer.
  const [isAsked, setIsAsked] = useState(false);
  const question = questionOf(values);
  const answer = useAnswer({ purpose: "ask", question, isAsked });
  const words = useAnswerWords(answer, question);
  const reason = useRef<HTMLDivElement>(null);
  const { kind } = answer;

  const change = (patch: Partial<CheckValues>) => {
    setIsAsked(true);
    setValues((v) => ({ ...v, ...patch }));
  };
  // The key that was pressed goes away with the old answer, so the focus moves to the new one.
  const use = ({ date, end }: Partial<Question>) => {
    change({ ...(date ? { date } : {}), ...(end ? { end } : {}) });
    reason.current?.focus();
  };

  return (
    <CheckShop
      title={t("title")}
      kind={kind}
      words={words}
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
          <div
            ref={reason}
            tabIndex={-1}
            className="flex min-h-[8.75rem] flex-col justify-between gap-2"
          >
            <AnswerReason answer={answer} words={words} jobs={jobs.data} />
            <div className="flex min-h-15 flex-wrap items-stretch gap-1">
              {kind === "unasked" ? (
                <Button className="flex-1" onClick={() => use({})}>
                  {t("ask")}
                </Button>
              ) : kind === "yes" ? (
                <Button className="flex-1" onClick={() => onAdd(values)}>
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
    >
      <WhenFields values={values} today={now.date} onChange={change} />
      <BreakCups
        value={values.breakMinutes}
        onChange={(breakMinutes) => change({ breakMinutes })}
      />
      <AnswerDetails answer={answer} question={question} />
      {kind === "risky" ? (
        <Button variant="secondary" onClick={() => onAdd(values)}>
          {t("addRisky")}
        </Button>
      ) : null}
    </CheckShop>
  );
}
