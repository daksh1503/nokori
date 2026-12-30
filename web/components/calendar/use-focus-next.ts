import { useCallback, useEffect, useRef, type RefObject } from "react";

import { focusOn } from "./scrolling";

/**
 * Closing a box takes the focused key away. The function names where the focus
 * goes instead: the first of these selectors that is on the page after the next
 * drawing.
 */
export function useFocusNext(boxRef: RefObject<HTMLElement | null>) {
  const wanted = useRef<string[]>([]);
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !wanted.current.length) return;
    const found = wanted.current.map((selector) => box.querySelector<HTMLElement>(selector));
    wanted.current = [];
    focusOn(found.find((element) => element !== null) ?? null);
  });
  return useCallback((...selectors: string[]) => {
    wanted.current = selectors;
  }, []);
}
