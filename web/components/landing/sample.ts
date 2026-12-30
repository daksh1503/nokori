import type { Question } from "@/components/check/question";
import type {
  DateString,
  HoursLeft,
  Meter,
  OutlookDay,
  ShiftCheck,
  ShiftIssue,
  Window,
} from "@/lib/api";

/*
 * The weeks the landing page explains the rule with. Every figure was
 * recorded from the real rules engine, none is worked out here:
 *
 *   1. POST /api/demo/session, then remove its shifts and vacations.
 *   2. POST /api/shifts for each day of SAMPLE_DAYS; `outlook` of
 *      GET /api/status (on 28 Dec 2026) gives SAMPLE_WINDOWS.
 *   3. In another session POST the shifts up to Tue 12 Jan, each two weeks
 *      later, so that the page never tells two stories about the same days.
 *   4. GET /api/status?date=2027-01-29 gives SAMPLE_TODAY, and
 *      POST /api/check-shift for each question gives SAMPLE_ASKS.
 *
 * tests/unit/landing-sample.test.ts holds the recorded answers next to these.
 */

export type SampleJob = "konbini" | "ramen";

/** The demo's two jobs, in its colours. */
export const SAMPLE_JOBS: Record<SampleJob, { color: string }> = {
  konbini: { color: "#0F766E" },
  ramen: { color: "#C2410C" },
};

export type SampleDay = { date: DateString; minutes: number; job: SampleJob | null };

/** Mon 4 to Sun 17 January: two calendar weeks. */
export const SAMPLE_DAYS: readonly SampleDay[] = [
  { date: "2027-01-04", minutes: 0, job: null },
  { date: "2027-01-05", minutes: 240, job: "konbini" },
  { date: "2027-01-06", minutes: 0, job: null },
  { date: "2027-01-07", minutes: 0, job: null },
  { date: "2027-01-08", minutes: 360, job: "ramen" },
  { date: "2027-01-09", minutes: 360, job: "konbini" },
  { date: "2027-01-10", minutes: 360, job: "konbini" },
  { date: "2027-01-11", minutes: 240, job: "konbini" },
  { date: "2027-01-12", minutes: 360, job: "ramen" },
  { date: "2027-01-13", minutes: 180, job: "ramen" },
  { date: "2027-01-14", minutes: 0, job: null },
  { date: "2027-01-15", minutes: 240, job: "konbini" },
  { date: "2027-01-16", minutes: 300, job: "konbini" },
  { date: "2027-01-17", minutes: 0, job: null },
];

const of28h = (
  usedMinutes: number,
  remainingMinutes: number,
  bufferLeftMinutes: number,
  status: Meter["status"],
): Meter => ({
  rule: "class_window_cap",
  capMinutes: 1680,
  usedMinutes,
  remainingMinutes,
  bufferLeftMinutes,
  status,
});

export type SampleWindow = Pick<OutlookDay, "windowStart" | "date" | "window">;

/** Every 7 days in a row within the two weeks. `date` is the last of them. */
export const SAMPLE_WINDOWS: readonly SampleWindow[] = [
  { windowStart: "2027-01-04", date: "2027-01-10", window: of28h(1320, 360, 270, "ok") },
  { windowStart: "2027-01-05", date: "2027-01-11", window: of28h(1560, 120, 30, "ok") },
  { windowStart: "2027-01-06", date: "2027-01-12", window: of28h(1680, 0, -90, "caution") },
  { windowStart: "2027-01-07", date: "2027-01-13", window: of28h(1860, -180, -270, "over") },
  { windowStart: "2027-01-08", date: "2027-01-14", window: of28h(1860, -180, -270, "over") },
  { windowStart: "2027-01-09", date: "2027-01-15", window: of28h(1740, -60, -150, "over") },
  { windowStart: "2027-01-10", date: "2027-01-16", window: of28h(1680, 0, -90, "caution") },
  { windowStart: "2027-01-11", date: "2027-01-17", window: of28h(1320, 360, 270, "ok") },
];

/** Where the calendar weeks and the worst 7 days are in SAMPLE_WINDOWS. */
export const FIRST_WEEK = SAMPLE_WINDOWS[0]!;
export const SECOND_WEEK = SAMPLE_WINDOWS[7]!;
export const WORST_WINDOW = SAMPLE_WINDOWS[3]!;

export const SAMPLE_BUFFER_MINUTES = 90;

/** What Home would say on Fri 29 January. */
export const SAMPLE_TODAY: HoursLeft = {
  date: "2027-01-29",
  windowStart: "2027-01-23",
  windowEnd: "2027-01-29",
  binding: of28h(1320, 360, 270, "ok"),
};

type Days = readonly [start: DateString, end: DateString];

/** A window as the engine tells it, without the list of its days. */
const windowOf = ([start, end]: Days, binding: Meter): Window => ({
  start,
  end,
  classMinutes: binding.usedMinutes,
  totalMinutes: binding.usedMinutes,
  isCrossover: false,
  status: binding.status,
  binding,
  caps: [binding],
  days: [],
});

const tightestOf = ([windowStart, windowEnd]: Days, meter: Meter): ShiftCheck["tightest"] => ({
  windowStart,
  windowEnd,
  meter,
});

const issueOf = (
  [windowStart, windowEnd]: Days,
  m: Pick<ShiftIssue, "usedMinutes" | "remainingMinutes" | "status">,
  overByMinutes: number,
  intoBufferMinutes: number,
): ShiftIssue => ({
  rule: "class_window_cap",
  windowStart,
  windowEnd,
  capMinutes: 1680,
  ...m,
  overByMinutes,
  intoBufferMinutes,
  preExisting: false,
});

const JAN_21_27: Days = ["2027-01-21", "2027-01-27"];
const JAN_22_28: Days = ["2027-01-22", "2027-01-28"];
const JAN_23_29: Days = ["2027-01-23", "2027-01-29"];
const BY_3H = { usedMinutes: 1860, remainingMinutes: -180, status: "over" } as const;

/** One question to "Can I take this shift?" and what the engine answered. */
export type SampleAsk = { question: Question; check: ShiftCheck };

export const SAMPLE_ASKS: readonly SampleAsk[] = [
  {
    question: { date: "2027-01-27", start: "19:00", end: "22:00", breakMinutes: 0 },
    check: {
      safe: false,
      proposedMinutes: 180,
      maxSafeMinutes: 0,
      legalMaxMinutes: 0,
      safetyBufferMinutes: SAMPLE_BUFFER_MINUTES,
      issues: [issueOf(JAN_21_27, BY_3H, 180, 270), issueOf(JAN_22_28, BY_3H, 180, 270)],
      busiestBefore: windowOf(JAN_21_27, of28h(1680, 0, -90, "caution")),
      busiestAfter: windowOf(JAN_21_27, of28h(1860, -180, -270, "over")),
      tightest: tightestOf(JAN_21_27, of28h(1860, -180, -270, "over")),
      overlaps: [],
      nextSafeDate: "2027-01-29",
    },
  },
  {
    question: { date: "2027-01-29", start: "19:00", end: "22:00", breakMinutes: 0 },
    check: {
      safe: true,
      proposedMinutes: 180,
      maxSafeMinutes: 270,
      legalMaxMinutes: 720,
      safetyBufferMinutes: SAMPLE_BUFFER_MINUTES,
      issues: [],
      busiestBefore: windowOf(JAN_23_29, of28h(1320, 360, 270, "ok")),
      busiestAfter: windowOf(JAN_23_29, of28h(1500, 180, 90, "ok")),
      tightest: tightestOf(JAN_23_29, of28h(1500, 180, 90, "ok")),
      overlaps: [],
      nextSafeDate: null,
    },
  },
  {
    question: { date: "2027-01-29", start: "17:00", end: "22:00", breakMinutes: 0 },
    check: {
      safe: true,
      proposedMinutes: 300,
      maxSafeMinutes: 270,
      legalMaxMinutes: 360,
      safetyBufferMinutes: SAMPLE_BUFFER_MINUTES,
      issues: [
        issueOf(JAN_23_29, { usedMinutes: 1620, remainingMinutes: 60, status: "caution" }, 0, 30),
      ],
      busiestBefore: windowOf(JAN_23_29, of28h(1320, 360, 270, "ok")),
      busiestAfter: windowOf(JAN_23_29, of28h(1620, 60, -30, "caution")),
      tightest: tightestOf(JAN_23_29, of28h(1620, 60, -30, "caution")),
      overlaps: [],
      nextSafeDate: "2027-01-30",
    },
  },
];
