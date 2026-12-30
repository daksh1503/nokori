import { useEffect, useRef, useState, type RefObject } from "react";

import { canMove } from "@/lib/movement";

/*
 * The page itself scrolls; the head sticks to the top and, on phones, the text
 * box to the bottom. What the student asked for is brought between the two.
 */

/**
 * The head and the box stick to the window only while at least half of it stays for
 * the map, and the box still has room for its words in the student's own text size.
 * Else (a laptop at 400% zoom, a phone with very large text) they scroll with the
 * page, and the page's box has `data-flow`.
 */
const LEAST_BOX_REM = 13;

export function hasRoomToStick(windowHeight: number, headHeight: number, rem: number): boolean {
  return windowHeight / 2 - headHeight >= LEAST_BOX_REM * rem;
}

export const isInFlow = (element: HTMLElement): boolean => element.closest("[data-flow]") !== null;

/** The focus goes there. The page moves only when the box does not stick to the window. */
export function focusOn(element: HTMLElement | null): void {
  element?.focus({ preventScroll: !isInFlow(element) });
}

/** The part of the window between the head and a text box at the bottom. */
export type Opening = { top: number; bottom: number };

const FOCUS_RING = 6;

/** Height the text box takes from the map: nothing when it stands beside it. */
const heightBelow = (head: HTMLElement, side: HTMLElement): number =>
  side.getBoundingClientRect().left > head.getBoundingClientRect().left + 200
    ? 0
    : side.offsetHeight;

export function openingBetween(head: HTMLElement | null, side: HTMLElement | null): Opening {
  if (!head || !side || isInFlow(head)) return { top: 0, bottom: window.innerHeight };
  return { top: head.offsetHeight, bottom: window.innerHeight - heightBelow(head, side) };
}

/**
 * Keeps CSS variables on the page's box: what lies above the page (the demo
 * line), the height of the head, and what the text box takes at the bottom,
 * which it also returns. The focus never lands behind the head or the box.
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
    const root = document.documentElement;
    let isFirst = true;
    const measure = () => {
      const above = box.getBoundingClientRect().top + window.scrollY;
      box.style.setProperty("--above", `${above}px`);
      box.style.setProperty("--head", `${head.offsetHeight}px`);
      const rem = parseFloat(getComputedStyle(root).fontSize);
      const sticks = hasRoomToStick(window.innerHeight, head.offsetHeight, rem);
      box.toggleAttribute("data-flow", !sticks);
      const taken = sticks ? heightBelow(head, side) : 0;
      box.style.setProperty("--box", `${taken}px`);
      // What takes the focus is scrolled clear of both by the browser itself.
      root.style.scrollPaddingTop = sticks ? `${head.offsetHeight + FOCUS_RING}px` : "";
      root.style.scrollPaddingBottom = `${taken + FOCUS_RING}px`;
      setBoxHeight(taken);
      // A page that opens with something in its box: only now it is known that the box is far below.
      const opened = document.activeElement;
      if (isFirst && !sticks && opened && side.contains(opened)) opened.scrollIntoView();
      isFirst = false;
    };
    const observer = new ResizeObserver(measure);
    for (const part of [box, head, side]) observer.observe(part);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      root.style.scrollPaddingTop = "";
      root.style.scrollPaddingBottom = "";
    };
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
