"use client";

import { useEffect, useState } from "react";

import type { Answer } from "./use-answer";

/** A question before something typed is left behind. */
export type Question = {
  /** The step with the form. */
  of: number;
  /** Where it was asked. */
  at: number;
  isLeaving: boolean;
  goOn: () => void;
};

type Ways = {
  step: number;
  go: (step: number) => void;
  /** The saved-at-once answers, each with the step it belongs to. */
  answers: readonly { step: number; answer: Pick<Answer<never>, "keep"> }[];
  /** The steps with something typed and not saved. */
  unsaved: readonly number[];
  /** A form is being saved right now. */
  isSaving: () => boolean;
  onRefused: () => void;
  onLeave: () => void;
};

/**
 * Every way on from a step, and out of the screen. An answer is saved first; a
 * refusal keeps the student here, at the step with the reason.
 */
export function useWaysOn({ step, go, answers, unsaved, isSaving, onRefused, onLeave }: Ways) {
  const [asked, setAsked] = useState<Question | null>(null);
  const [waiting, setWaiting] = useState<"on" | "later" | null>(null);
  const question = asked && asked.at === step && unsaved.includes(asked.of) ? asked : null;

  // Closing the window or loading it again would lose the form.
  const hasUnsaved = unsaved.length > 0;
  useEffect(() => {
    if (!hasUnsaved) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [hasUnsaved]);

  /** Saves the answers of these steps; false when one was refused. */
  const keep = async (steps: typeof answers) => {
    for (const { step: of, answer } of steps) {
      if (await answer.keep()) continue;
      if (of !== step) go(of);
      onRefused();
      return false;
    }
    return true;
  };

  /** Asks about each form that is still open, then goes. */
  const leavePast = (done: number) => {
    const of = unsaved.find((s) => s > done);
    if (of === undefined) {
      setAsked(null);
      onLeave();
    } else setAsked({ of, at: step, isLeaving: true, goOn: () => leavePast(of) });
  };

  const run = async (from: "on" | "later", work: () => Promise<void> | void) => {
    if (waiting || isSaving()) return;
    setWaiting(from);
    await work();
    setWaiting(null);
  };

  return {
    question,
    waiting,
    closeQuestion: () => setAsked(null),
    next: () =>
      run("on", async () => {
        if (!(await keep(answers.filter((a) => a.step === step)))) return;
        if (!unsaved.includes(step)) return go(step + 1);
        const goOn = () => {
          setAsked(null);
          go(step + 1);
        };
        setAsked({ of: step, at: step, isLeaving: false, goOn });
      }),
    leave: (from: "on" | "later") =>
      run(from, async () => {
        if (await keep(answers)) leavePast(0);
      }),
  };
}
