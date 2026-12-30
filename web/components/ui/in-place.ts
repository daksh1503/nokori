import { useLayoutEffect } from "react";

/*
 * One sheet often gives way to another: the board to "Add a shift", and back. The
 * second then stands there at once. If it rose from the bottom again, the street
 * would flash up between the two.
 */

/** React takes one sheet away and puts the next one there in the same moment. */
const SAME_MOMENT_MS = 60;
let endedAt = -Infinity;
/** So many ways lead to a sheet just now that has its own way of coming (the closing circle). */
let expected = 0;

/** For every sheet: remembers when one closes. */
export function useSheetEnds(isOpen: boolean): void {
  useLayoutEffect(() => {
    if (!isOpen) return;
    return () => {
      endedAt = performance.now();
    };
  }, [isOpen]);
}

/** Has one sheet just given way to another? */
export const isFollowing = (ended: number, now: number): boolean => now - ended <= SAME_MOMENT_MS;

/** The sheet that opens next stands there at once. Returns the way to call it off. */
export function expectSheet(): () => void {
  let isOn = true;
  expected += 1;
  return () => {
    if (isOn) expected -= 1;
    isOn = false;
  };
}

/** A ref for the parts of a sheet: directly after another sheet, or under the circle, they do not come in anew. */
export function inPlace(part: HTMLElement | null): void {
  if (!part?.getAnimations) return;
  if (!expected && !isFollowing(endedAt, performance.now())) return;
  for (const animation of part.getAnimations()) animation.finish();
}
