import { useEffect, useRef, useState, type RefObject } from "react";

import { canMove } from "@/lib/movement";

/*
 * The page itself scrolls; the head sticks to the top and, on phones, the text
 * box to the bottom. What the student asked for is brought between the two.
 */

/** The part of the window between the head and a text box at the bottom. */
export type Opening = { top: number; bottom: number };

/** Height the text box takes from the map: nothing when it stands beside it. */
const heightBelow = (head: HTMLElement, side: HTMLElement): number =>
  side.getBoundingClientRect().left > head.getBoundingClientRect().left + 200
    ? 0
    : side.offsetHeight;

export function openingBetween(head: HTMLElement | null, side: HTMLElement | null): Opening {
  if (!head || !side) return { top: 0, bottom: window.innerHeight };
  return { top: head.offsetHeight, bottom: window.innerHeight - heightBelow(head, side) };
}

/**
 * Keeps CSS variables on the page's box: what lies above the page (the demo
 * line), the height of the head, and what the text box takes at the bottom,
 * which it also returns.
 */
export function usePageMeasures(
  boxRef: RefObject<HTMLElement | null>,
  headRef: RefObject<HTMLElement | null>,
  sideRef: RefObject<HTMLElement | null>,
): number {
  const [boxHeight, setBoxHeight] = useState(0);
  useEffect(() => {
    const [box, head, side] = [boxRef.current, headRef.current, sideRef.current];
    if (!box || !head || !side || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const above = box.getBoundingClientRect().top + window.scrollY;
      box.style.setProperty("--above", `${above}px`);
      box.style.setProperty("--head", `${head.offsetHeight}px`);
      const taken = heightBelow(head, side);
      box.style.setProperty("--box", `${taken}px`);
      setBoxHeight(taken);
    });
    for (const part of [box, head, side]) observer.observe(part);
    return () => observer.disconnect();
  }, [boxRef, headRef, sideRef]);
  return boxHeight;
}

/** Scrolls as little as needed so that this part of the page can be seen; its top wins. */
export function bringIntoView(from: number, to: number, opening: Opening, jump = false): void {
  const high = to - from;
  const room = opening.bottom - opening.top;
  let by = 0;
  if (from < opening.top || high > room) by = from - opening.top;
  else if (to > opening.bottom) by = to - opening.bottom;
  if (Math.abs(by) < 2) return;
  window.scrollBy({ top: by, behavior: jump || !canMove() ? "auto" : "smooth" });
}

/** A value from the last time the screen was drawn. */
export function usePrevious<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
