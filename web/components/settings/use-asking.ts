"use client";

import { useRef, useState } from "react";

/**
 * A question that takes the place of the button that asked it. When the answer
 * is no, the button comes back and has the focus again.
 */
export function useAsking() {
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return {
    asking,
    trigger,
    ask: () => setAsking(true),
    drop: () => {
      setAsking(false);
      window.setTimeout(() => trigger.current?.focus());
    },
  };
}
