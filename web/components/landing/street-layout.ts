import type { Grid } from "@/lib/pixel/stage";

/** Days in the frame that walks along the street. */
export const FRAME_DAYS = 7;

/** Where the days stand on the landing street, in dots. */
export type StreetLayout = {
  /** Width of one day. */
  cell: number;
  /** All days fit: the frame walks. Otherwise the frame stays and the street moves. */
  fits: boolean;
  /** Left edge of the first day while the frame is on it. */
  left: number;
};

const SMALLEST_BIG_CELL = 24;
const LARGEST_CELL = 34;
/** Free dots at both ends: on wide streets the student walks there. */
const SIDE = { fits: 28, moves: 3 };

export function streetLayout({ width }: Pick<Grid, "width">, days: number): StreetLayout {
  const all = Math.floor((width - SIDE.fits * 2) / days);
  if (all >= SMALLEST_BIG_CELL) {
    const cell = Math.min(LARGEST_CELL, all);
    return { cell, fits: true, left: Math.round((width - cell * days) / 2) };
  }
  const cell = Math.min(LARGEST_CELL, Math.floor((width - SIDE.moves * 2) / FRAME_DAYS));
  return { cell, fits: false, left: Math.round((width - cell * FRAME_DAYS) / 2) };
}

/** How far the street has moved to the left when the frame is on day `at`. */
export const streetShift = ({ cell, fits }: StreetLayout, at: number): number =>
  fits ? 0 : Math.round(at * cell);

/** Left edge of the frame when it is on day `at`. */
export const frameLeft = ({ cell, fits, left }: StreetLayout, at: number): number =>
  fits ? left + Math.round(at * cell) : left;

/** One picture's step of the frame towards a day. */
export function glide(at: number, goal: number, seconds: number, still: boolean): number {
  if (still || Math.abs(goal - at) < 0.02) return goal;
  return at + (goal - at) * Math.min(1, seconds * 7);
}
