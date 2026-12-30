"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import type { ShiftCheck, ShiftCheckInput } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";
import { useReturn } from "@/lib/use-return";

import { shorterQuestion, verdictOf } from "./question";

/** Time to finish typing or pressing before the question is sent. */
export const WAIT_MS = 250;
/** After this long the form says that the connection is slow. */
export const SLOW_MS = 3000;
/** After this long the question has failed: nobody stands at a shop door for longer. */
export const STOP_MS = 8000;

type Settled = {
  key: string;
  check?: ShiftCheck;
  error?: unknown;
  /** The shorter shift, after the engine said yes to it. */
  shorter?: ShiftCheckInput;
  /** Everything there is to offer is known. */
  complete: boolean;
};

export type CheckState =
  | { state: "idle" }
  | { state: "asking"; isSlow: boolean }
  | { state: "failed"; error: unknown; retry: () => void }
  | { state: "answered"; check: ShiftCheck; shorter?: ShiftCheckInput; complete: boolean };

/** The answer, or a failure when none has come in time. */
function inTime<T>(answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no answer in time")), STOP_MS);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

/**
 * Whether a change of the hours is on its way to the server: a shift, a limit, a
 * vacation, the time zone. All of them name the calendar. Until then no answer counts it.
 */
function useIsSaving(): boolean {
  const cache = useCache();
  return useSyncExternalStore(
    cache.subscribe,
    () => cache.isSaving("calendar"),
    () => false,
  );
}

/**
 * Asks "Can I take this shift?" whenever the question changes, when the day
 * (`today`) changes and when the app comes back into view. The old answer is
 * gone at once, and one that comes late is ignored. While a change of the hours is
 * being saved it waits, and then asks again: the hours have changed. Pass null while
 * there is nothing to ask.
 */
export function useCheck(question: ShiftCheckInput | null, today: string): CheckState {
  const api = useApi();
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [slowKey, setSlowKey] = useState("");
  const isSaving = useIsSaving();
  const [wasSaving, setWasSaving] = useState(isSaving);
  if (isSaving !== wasSaving) {
    setWasSaving(isSaving);
    setSettled(null);
  }
  const input = question ? JSON.stringify(question) : "";
  const key = `${attempt}:${today}:${input}`;

  useEffect(() => {
    if (!input) return;
    let current = true;
    let slow: ReturnType<typeof setTimeout> | undefined;
    const settle = (s: Omit<Settled, "key">) => {
      if (current) setSettled({ key, ...s });
    };
    const ask = async () => {
      const asked = JSON.parse(input) as ShiftCheckInput;
      slow = setTimeout(() => setSlowKey(key), SLOW_MS);
      try {
        const check = await inTime(api.checkShift(asked));
        const shorter = shorterQuestion(asked, check);
        settle({ check, complete: !shorter });
        if (!shorter || !current) return;
        const isYes = await inTime(api.checkShift(shorter)).then(
          (c) => verdictOf(c) === "yes",
          () => false,
        );
        settle({ check, shorter: isYes ? shorter : undefined, complete: true });
      } catch (error) {
        settle({ error, complete: true });
      }
    };
    const tooLong = () => settle({ error: new Error("still saving"), complete: true });
    const timer = isSaving ? setTimeout(tooLong, STOP_MS) : setTimeout(() => void ask(), WAIT_MS);
    if (isSaving) slow = setTimeout(() => setSlowKey(key), SLOW_MS);
    return () => {
      current = false;
      clearTimeout(timer);
      clearTimeout(slow);
    };
  }, [input, key, api, isSaving]);

  const askAgain = useCallback(() => setAttempt((n) => n + 1), []);
  useReturn(askAgain);

  if (!question) return { state: "idle" };
  if (settled?.key !== key) return { state: "asking", isSlow: slowKey === key };
  if (!settled.check) return { state: "failed", error: settled.error, retry: askAgain };
  const { check, shorter, complete } = settled;
  return { state: "answered", check, shorter, complete };
}
