"use client";

import { useRef, useState } from "react";

/**
 * What is typed in a form. A save takes a while and typing goes on: after it,
 * `isStill` tells whether the form holds only what was sent. If not, the form
 * has to stay open, or the newer words would be lost.
 */
export function useTyped<T extends object>(start: T) {
  const [typed, setTyped] = useState(start);
  const latest = useRef(start);
  return {
    typed,
    change(patch: Partial<T>) {
      latest.current = { ...latest.current, ...patch };
      setTyped(latest.current);
    },
    isStill: (sent: T) =>
      (Object.keys(sent) as (keyof T)[]).every((key) => latest.current[key] === sent[key]),
  };
}
