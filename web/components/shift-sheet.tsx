"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";

import { AnswerLine } from "@/components/check-result";
import { AnswerCard, isSavable } from "@/components/check/answer-card";
import { NoJobs } from "@/components/check/job-fields";
import { NotSaved, type Refusal } from "@/components/check/not-saved";
import { isSameTime, questionOf } from "@/components/check/question";
import { useAnswer, useAnswerWords } from "@/components/check/use-answer";
import { useNow } from "@/components/check/use-now";
import { useShiftForm } from "@/components/check/use-shift-form";
import { useShortScreen } from "@/components/check/use-short-screen";
import { BoardRoof } from "@/components/frame/board-roof";
import { Cork } from "@/components/frame/cork";
import { ShiftFields, type ShiftFormValues } from "@/components/shift-form";
import { Plate, Sign } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import { ErrorState, Loading } from "@/components/ui/states";
import type { Shift, ShiftInput } from "@/lib/api";

export type ShiftSheetState = {
  /** A number for each opening: what was typed in one form never shows up in another. */
  id?: number;
  /** The shift being edited; absent when adding. */
  editing?: Shift;
  values: ShiftFormValues;
  /** Set when the last save failed. */
  serverError?: Refusal;
};

export function toInput(v: ShiftFormValues): ShiftInput {
  return {
    jobId: v.jobId,
    branchId: v.branchId || null,
    date: v.date,
    start: v.start,
    end: v.end,
    breakMinutes: Number(v.breakMinutes) || 0,
    note: v.note.trim(),
  };
}

type Handlers = {
  onClose: () => void;
  onSave: (values: ShiftFormValues, editing?: Shift) => void;
  onDelete: (shift: Shift) => void;
};

/** Add or change a shift, on the notice board. */
export function ShiftSheet({ state, ...handlers }: { state: ShiftSheetState | null } & Handlers) {
  if (!state) return null;
  return (
    <OpenShiftSheet key={state.id ?? state.editing?.id ?? "new"} state={state} {...handlers} />
  );
}

/**
 * Lower than this, the answer is one line at the top, and the keys end the form.
 * On wide screens the form has two halves and needs less height.
 */
const SHORT = 740;
const SHORT_WIDE = 640;

function OpenShiftSheet({
  state,
  onClose,
  onSave,
  onDelete,
}: { state: ShiftSheetState } & Handlers) {
  const t = useTranslations("Shift");
  const { editing, serverError } = state;
  const formId = useId();
  const isShort = useShortScreen(SHORT, SHORT_WIDE);
  const now = useNow();
  const form = useShiftForm({ given: state.values, editing, isReturned: !!serverError, now });
  const { values } = form;
  const question = questionOf(values);
  const answer = useAnswer({ purpose: "save", question, excludeShiftId: editing?.id });
  const words = useAnswerWords(answer, question);
  const [isTouched, setIsTouched] = useState(false);

  const refusal = isTouched ? undefined : serverError;
  const change = (patch: Partial<ShiftFormValues>) => {
    setIsTouched(true);
    form.change(patch);
  };
  // A new note or another branch changes no hours: that needs no answer.
  const isSame = !!editing && isSameTime(question, editing);
  const canSave =
    (isSame || isSavable(answer.kind)) &&
    !refusal?.conflicts?.length &&
    // else it would be saved without its branch, and nobody would say so
    !form.isLoadingBranches;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canSave) onSave(values, editing);
  };

  const hasForm = !form.isLoading && !form.error && form.jobs.length > 0;
  const card = hasForm ? (
    <AnswerCard
      answer={answer}
      words={words}
      question={question}
      jobs={form.allJobs}
      editing={editing}
      isSame={isSame}
      canSave={canSave}
      formId={formId}
      onChange={change}
      onDelete={onDelete}
    />
  ) : null;
  const bar =
    refusal || (isShort && card) ? (
      <>
        {refusal ? <NotSaved refusal={refusal} jobs={form.allJobs} /> : null}
        {isShort && card ? (
          <Plate aria-hidden="true">
            <AnswerLine kind={answer.kind} words={words} />
          </Plate>
        ) : null}
      </>
    ) : undefined;

  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={<Sign>{editing ? t("editTitle") : t("addTitle")}</Sign>}
      scene={<BoardRoof className="[@media(max-height:799px)]:hidden" />}
      sceneFrom="wide"
      wall={<Cork />}
      unsaved={form.isChanged}
      bar={bar}
      footer={isShort ? undefined : card}
    >
      {hasForm ? (
        <form id={formId} onSubmit={submit} noValidate>
          <ShiftFields
            values={values}
            editing={editing}
            jobs={form.jobs}
            branches={form.branches}
            retryBranches={form.retryBranches}
            last={form.last}
            today={now.date}
            onChange={change}
          />
        </form>
      ) : (
        <Plate>
          {form.isLoading ? (
            <Loading />
          ) : form.error ? (
            <ErrorState error={form.error} onRetry={form.retry} />
          ) : (
            <NoJobs onLeave={onClose} />
          )}
        </Plate>
      )}
      {isShort ? <div className="mt-3">{card}</div> : null}
    </Sheet>
  );
}
