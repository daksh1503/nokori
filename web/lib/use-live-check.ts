"use client";

import { useEffect, useState } from "react";

import type { ShiftCheck, ShiftCheckInput } from "./api";
import { isValidTime } from "./dates";
import { useApi } from "./query";

type LiveCheck = { check?: ShiftCheck; loading: boolean; error?: unknown };
type Answer = { key: string; check?: ShiftCheck; error?: unknown };

function isComplete(input: ShiftCheckInput | null): input is ShiftCheckInput {
  return !!input && !!input.date && isValidTime(input.start) && isValidTime(input.end);
}

/**
 * Runs "Can I take this shift?" as the user types, debounced. Only the answer
 * for the latest input counts; while a newer one is on its way the previous
 * answer stays on screen (marked loading) to avoid flicker. Incomplete input
 * gives no answer.
 */
export function useLiveCheck(input: ShiftCheckInput | null, delay = 300): LiveCheck {
  const api = useApi();
  const [answer, setAnswer] = useState<Answer>({ key: "" });
  const complete = isComplete(input);
  const key = complete ? JSON.stringify(input) : "";

  useEffect(() => {
    if (!key) return;
    let live = true;
    const timer = setTimeout(() => {
      api.checkShift(JSON.parse(key) as ShiftCheckInput).then(
        (check) => live && setAnswer({ key, check }),
        (error: unknown) => live && setAnswer({ key, error }),
      );
    }, delay);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, api, delay]);

  if (!key) return { loading: false };
  const fresh = answer.key === key;
  return { check: answer.check, loading: !fresh, error: fresh ? answer.error : undefined };
}
