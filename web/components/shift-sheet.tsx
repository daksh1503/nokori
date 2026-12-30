"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { AnswerLine, OverlapList } from "@/components/check-result";
import { AnswerCard, isSavable } from "@/components/check/answer-card";
import { isSameTime, questionOf } from "@/components/check/question";
import { useAnswer, useAnswerWords } from "@/components/check/use-answer";
import { useNow } from "@/components/check/use-now";
import { useShiftForm } from "@/components/check/use-shift-form";
import { useShortScreen } from "@/components/check/use-short-screen";
import { Cork } from "@/components/frame/cork";
import { PixelIcon } from "@/components/pixel-icon";
import { ShiftFields, type ShiftFormValues } from "@/components/shift-form";
import { Sprite } from "@/components/town/sprite";
import { TownLink } from "@/components/town/town";
import { buttonClass } from "@/components/ui/button";
import { Plate, Sign } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState, Loading } from "@/components/ui/states";
import type { Job, Shift, ShiftConflict, ShiftInput } from "@/lib/api";
import { NEUTRAL_JOB } from "@/lib/pixel/px";
import { shopPic } from "@/lib/pixel/shop";

export type ShiftSheetState = {
  /** The shift being edited; absent when adding. */
  editing?: Shift;
  values: ShiftFormValues;
  /** Set when the last save failed. `code` is the server's; only known ones get a reason. */
  serverError?: { code?: string; conflicts?: ShiftConflict[] };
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
  return <OpenShiftSheet key={state.editing?.id ?? "new"} state={state} {...handlers} />;
}

/** Lower than this, the answer is one line at the top, and the keys end the form. */
const SHORT = 740;

function OpenShiftSheet({
  state,
  onClose,
  onSave,
  onDelete,
}: { state: ShiftSheetState } & Handlers) {
  const t = useTranslations("Shift");
  const { editing, serverError } = state;
  const formId = useId();
  const isShort = useShortScreen(SHORT);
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
  const canSave = (isSame || isSavable(answer.kind)) && !refusal?.conflicts?.length;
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
            <NoJobs onClose={onClose} />
          )}
        </Plate>
      )}
      {isShort ? <div className="mt-3">{card}</div> : null}
    </Sheet>
  );
}

const KNOWN_REASONS = ["not_found", "rate_limited", "invalid_request"] as const;

/** The save failed: nothing is lost, and why, when that is known. */
function NotSaved({
  refusal,
  jobs,
}: {
  refusal: NonNullable<ShiftSheetState["serverError"]>;
  jobs?: Job[];
}) {
  const t = useTranslations("Shift");
  const tc = useTranslations("Check");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  const conflicts = refusal.conflicts ?? [];
  const reason = KNOWN_REASONS.find((code) => code === refusal.code);
  return (
    <div ref={box} tabIndex={-1} role="alert" className="plate">
      <p className="flex gap-2 font-bold text-status-over">
        <PixelIcon name="alert" />
        {t("notSaved")}
      </p>
      {reason ? <p>{t(`refused_${reason}`)}</p> : null}
      {conflicts.length ? (
        <>
          <p>{tc("overlap")}</p>
          <OverlapList overlaps={conflicts} jobs={jobs} />
          <p>{t("overlapFix")}</p>
        </>
      ) : null}
    </div>
  );
}

const closedShop = () => shopPic({ color: NEUTRAL_JOB, letter: "", open: false, size: "medium" });

function NoJobs({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Shift");
  return (
    <EmptyState
      icon={<Sprite pic={closedShop} />}
      title={t("noJobsTitle")}
      body={t("noJobsBody")}
      action={
        <TownLink href="/settings#jobs" onClick={onClose} className={buttonClass("primary")}>
          {t("noJobsAction")}
        </TownLink>
      }
    />
  );
}
