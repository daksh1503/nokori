"use client";

import { useCallback, useEffect, useState } from "react";

export const STEPS = 4;

/** "#3" is the third step; anything else the first one. */
export function stepOf(hash: string): number {
  const step = Number(/^#(\d)$/.exec(hash)?.[1] ?? 1);
  return step >= 1 && step <= STEPS ? step : 1;
}

/**
 * The step stands in the address, so the browser's own Back goes one step back
 * and a reload stays where it was.
 */
export function useStep(): { step: number; go: (step: number) => void; back: () => void } {
  const [step, setStep] = useState(() => stepOf(window.location.hash));
  useEffect(() => {
    const read = () => setStep(stepOf(window.location.hash));
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const go = useCallback((to: number) => {
    const next = Math.min(STEPS, Math.max(1, to));
    window.history.pushState(null, "", `#${next}`);
    setStep(next);
    window.scrollTo({ top: 0 });
  }, []);
  return { step, go, back: () => go(step - 1) };
}
