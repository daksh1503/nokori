/**
 * The accounts that are recorded, as days counted from Monday 28 December 2026.
 * The real API fills them; see record.ts. `null` is the demo as it is.
 */
type Shift = [day: number, job: number, start: string, end: string, breakMinutes?: number];
type Account = {
  jobs: { name: string; color: string; branch: string }[];
  shifts: Shift[];
  vacations?: [label: string, first: number, last: number][];
  permit?: "none";
};

const TWO_JOBS = [
  { name: "Konbini", color: "#0F766E", branch: "Shibuya store" },
  { name: "Ramen shop", color: "#C2410C", branch: "Ikebukuro" },
];
/** Too much for any 7 days: evenings of 6 hours, beginning on `first`. */
const fullWeek = (first: number, evenings = 5): Shift[] =>
  Array.from({ length: evenings }, (_, i) => [first + i, i % 2, "16:00", "22:00"]);

export const ACCOUNTS = {
  demo: null,
  /** Somebody who has just signed in for the first time. */
  new: { jobs: [], shifts: [] },
  /** Nothing is over a limit; one night shift goes past midnight. */
  fine: {
    jobs: TWO_JOBS,
    shifts: [
      [-4, 1, "18:00", "22:00"],
      [-1, 0, "10:00", "14:00"],
      [1, 0, "17:00", "21:00"],
      [5, 1, "20:00", "01:30"],
      [8, 0, "17:00", "21:00"],
      [13, 0, "10:00", "14:00"],
    ],
  },
  /**
   * Three weeks over the limit: one from 4 January that no single shift can put
   * right, one across the end of January, and one in the last days Home looks at.
   * Beside the second, a vacation day of 9 hours.
   */
  troubles: {
    jobs: TWO_JOBS,
    shifts: [...fullWeek(7, 6), ...fullWeek(31), [41, 0, "09:00", "18:00"], ...fullWeek(55)],
    vacations: [["Spring break", 40, 47]],
  },
  /**
   * Two problems that begin on the same day: a vacation day of 9 hours, and the
   * 7 days it is the first of.
   */
  "two-at-once": {
    jobs: TWO_JOBS,
    shifts: [
      [41, 0, "09:00", "18:00"],
      [43, 1, "16:00", "22:00"],
      [44, 0, "16:00", "22:00"],
      [45, 1, "16:00", "22:00"],
      [47, 0, "16:00", "22:00"],
    ],
    vacations: [["Spring break", 40, 44]],
  },
  /** The last 7 days are over the limit, and every shift in them is worked. */
  "all-worked": { jobs: TWO_JOBS, shifts: fullWeek(-4) },
  "no-permit": {
    jobs: TWO_JOBS,
    shifts: [[2, 0, "17:00", "22:00"], ...fullWeek(7)],
    permit: "none",
  },
} as const satisfies Record<string, Account | null>;

export type AccountName = keyof typeof ACCOUNTS;
export const accountOf = (name: AccountName): Account | null => ACCOUNTS[name] as Account | null;

/** The moment the clock of the recorded API stood at, and the clock of every test. */
export const NOW = "2026-12-28T22:40:00+09:00";
export const TODAY = "2026-12-28";
