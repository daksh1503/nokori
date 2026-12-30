import { useLayoutEffect } from "react";

/*
 * One sheet often gives way to another: the board to "Add a shift", and back. The
 * second then stands there at once. If it rose from the bottom again, the street
 * would flash up between the two.
 */

/** React takes one sheet away and puts the next one there in the same moment. */
const SAME_MOMENT_MS = 60;
let endedAt = -Infinity;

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

/** A ref for the parts of a sheet: directly after another sheet they do not come in anew. */
export function inPlace(part: HTMLElement | null): void {
  if (!part?.getAnimations || !isFollowing(endedAt, performance.now())) return;
  for (const animation of part.getAnimations()) animation.finish();
}
