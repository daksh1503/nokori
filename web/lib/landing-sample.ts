import type { Status } from "@/lib/api";

/*
 * The landing page's sample: 4 weeks from a Monday, going round and round,
 * three jobs. Only a picture of what Nokori does; no one's real hours.
 */

/** Hours as decimals; a shift past midnight is two pieces, the second on the next day. */
export type Piece = { s: number; e: number; j: 0 | 1 | 2 };

export const SAMPLE_JOBS = ["#0F766E", "#C2410C", "#7E22CE"] as const;

export const SAMPLE: Piece[][] = [
  [{ s: 17, e: 22, j: 0 }],
  [],
  [{ s: 18, e: 22, j: 1 }],
  [
    { s: 9, e: 13, j: 0 },
    { s: 18, e: 22, j: 1 },
  ],
  [],
  [{ s: 20, e: 24, j: 1 }],
  [
    { s: 0, e: 1.5, j: 1 },
    { s: 10, e: 15, j: 0 },
  ],
  [{ s: 16, e: 18, j: 2 }],
  [{ s: 17, e: 22, j: 0 }],
  [],
  [{ s: 18, e: 23, j: 1 }],
  [{ s: 6, e: 10, j: 0 }],
  [{ s: 10, e: 16, j: 0 }],
  [],
  [],
  [{ s: 18, e: 22, j: 1 }],
  [{ s: 16, e: 18, j: 2 }],
  [{ s: 17, e: 22, j: 0 }],
  [{ s: 21, e: 24, j: 1 }],
  [
    { s: 0, e: 2, j: 1 },
    { s: 12, e: 16, j: 2 },
  ],
  [{ s: 9, e: 14, j: 0 }],
  [{ s: 17, e: 21, j: 0 }],
  [],
  [{ s: 18, e: 22, j: 1 }],
  [{ s: 15, e: 17, j: 2 }],
  [{ s: 17, e: 22, j: 0 }],
  [{ s: 11, e: 17, j: 1 }],
  [],
];

/**
 * Minutes left under 28 hours, and the status, of the 7 days starting on each
 * sample day. Worked out by the rules engine (api/internal/rules, Safe mode,
 * class days, the default 90-minute buffer), never here: change the shifts and
 * these must be worked out again. A test checks that the two still agree.
 */
export const SAMPLE_WINDOWS: { left: number; status: Status }[] = [
  { left: 30, status: "caution" },
  { left: 210, status: "ok" },
  { left: -90, status: "over" },
  { left: 150, status: "ok" },
  { left: 330, status: "ok" },
  { left: 90, status: "caution" },
  { left: -30, status: "over" },
  { left: 360, status: "ok" },
  { left: 480, status: "ok" },
  { left: 540, status: "ok" },
  { left: 420, status: "ok" },
  { left: 420, status: "ok" },
  { left: 480, status: "ok" },
  { left: 480, status: "ok" },
  { left: 180, status: "ok" },
  { left: -60, status: "over" },
  { left: 180, status: "ok" },
  { left: 60, status: "caution" },
  { left: 240, status: "ok" },
  { left: 120, status: "ok" },
  { left: 120, status: "ok" },
  { left: 420, status: "ok" },
  { left: 360, status: "ok" },
  { left: 360, status: "ok" },
  { left: 360, status: "ok" },
  { left: 0, status: "caution" },
  { left: 300, status: "ok" },
  { left: 420, status: "ok" },
];
