import { describe, expect, it } from "vitest";

import {
  doubtOf,
  hasBegun,
  isLong,
  isSameTime,
  mainIssues,
  momentIn,
  nearestLimit,
  openingDay,
  questionOf,
  shorterQuestion,
  verdictOf,
} from "@/components/check/question";
import { lastShift } from "@/components/check/use-shift-form";
import type { Meter, Shift, ShiftIssue } from "@/lib/api";

import { checkOf } from "../render";

const q = (start: string, end: string, breakMinutes = 0, date = "2026-12-29") => ({
  date,
  start,
  end,
  breakMinutes,
});
const now = { date: "2026-12-28", time: "22:40" };

describe("the question", () => {
  it.each([
    ["17:00", "22:00", 0, null],
    ["", "22:00", 0, "unfinished"],
    ["17:00", "", 0, "unfinished"],
    ["17:00", "22:00", NaN, "badBreak"],
    ["17:00", "22:00", -1, "badBreak"],
    ["17:00", "17:00", 0, "same"],
    ["17:00", "18:00", 60, "break"], // exactly as long as the shift
    ["17:00", "18:00", 59, null], // one minute shorter
    ["22:00", "05:00", 60, null],
  ] as const)("%s–%s with a break of %s: %s", (start, end, pause, doubt) => {
    expect(doubtOf(q(start, end, pause))).toBe(doubt);
  });

  it.each([
    ["06:00", "22:00", false], // exactly 16 hours
    ["06:00", "22:01", true],
    ["22:00", "17:00", true],
    ["22:00", "05:00", false],
  ] as const)("%s–%s is long: %s", (start, end, long) => {
    expect(isLong(q(start, end))).toBe(long);
  });

  it.each([
    ["2026-12-28", "22:39", true],
    ["2026-12-28", "22:40", false], // this very minute
    ["2026-12-28", "22:41", false],
    ["2026-12-27", "23:00", true],
    ["2026-12-29", "00:00", false],
  ] as const)("a shift from %s %s has begun: %s", (date, start, begun) => {
    expect(hasBegun(q(start, "23:59", 0, date), now)).toBe(begun);
  });

  it("knows the time on the student's own clock", () => {
    const at = new Date("2026-12-28T15:05:00Z");
    expect(momentIn("Asia/Tokyo", at)).toEqual({ date: "2026-12-29", time: "00:05" });
    expect(momentIn("America/New_York", at)).toEqual({ date: "2026-12-28", time: "10:05" });
  });

  it("opens on a day whose start is still to come, unless a day was asked for", () => {
    expect(openingDay("", "17:00", now)).toBe("2026-12-29");
    expect(openingDay("", "23:00", now)).toBe("2026-12-28");
    expect(openingDay("2026-12-28", "17:00", now)).toBe("2026-12-28");
  });

  it("knows a saved shift by its day, its times and its break", () => {
    const saved = q("17:00", "22:00", 30) as Shift;
    expect(isSameTime(q("17:00", "22:00", 30), saved)).toBe(true);
    expect(isSameTime(q("17:01", "22:00", 30), saved)).toBe(false);
    expect(isSameTime(q("17:00", "22:01", 30), saved)).toBe(false);
    expect(isSameTime(q("17:00", "22:00", 31), saved)).toBe(false);
    expect(isSameTime(q("17:00", "22:00", 30, "2026-12-30"), saved)).toBe(false);
  });

  it("reads the break as it was typed", () => {
    const values = { date: "2026-12-29", start: "17:00", end: "22:00" };
    expect(questionOf({ ...values, breakMinutes: "" }).breakMinutes).toBe(0);
    expect(questionOf({ ...values, breakMinutes: "45" }).breakMinutes).toBe(45);
    expect(questionOf({ ...values, breakMinutes: "4x" }).breakMinutes).toBeNaN();
  });
});

describe("the answer", () => {
  // 26h worked already, 28h limit, 1h 30m safety buffer.
  it.each([
    [30, "yes"], // the longest safe length: the buffer is whole
    [31, "risky"], // one minute of the buffer
    [120, "risky"], // exactly at the limit
    [121, "no"], // one minute over
  ] as const)("%i minutes: %s", (minutes, verdict) => {
    expect(verdictOf(checkOf(minutes))).toBe(verdict);
  });

  it("is no when another shift is in the way, however short", () => {
    const overlaps = [{ id: "s", jobId: "j", date: "2026-12-19", start: "17:00", end: "22:00" }];
    expect(verdictOf(checkOf(1, { overlaps }))).toBe("overlap");
  });

  it("names the worst 7 days, and a vacation day that is over as well", () => {
    const issue = (extra: Partial<ShiftIssue>): ShiftIssue => ({
      ...checkOf(180).issues[0]!,
      ...extra,
    });
    const week = issue({ remainingMinutes: -60 });
    const worse = issue({ remainingMinutes: -300, windowStart: "2026-12-16" });
    const day = issue({
      rule: "vacation_daily_cap",
      date: "2026-12-19",
      remainingMinutes: -30,
    });
    const near = issue({ remainingMinutes: 20, status: "caution" });
    expect(mainIssues(checkOf(180, { issues: [near, week, worse, day] }))).toEqual([worse, day]);
    expect(mainIssues(checkOf(180, { issues: [near] }))).toEqual([near]);
    expect(mainIssues(checkOf(10))).toEqual([]);
  });

  it("names the nearest weekly limit of the busiest 7 days for a yes", () => {
    const check = checkOf(20);
    const busiest = check.busiestAfter;
    const meter = (extra: Partial<Meter>): Meter => ({ ...busiest.binding, ...extra });
    const week = meter({ remainingMinutes: 100 });
    const classDays = meter({ rule: "standard_class_day_cap", remainingMinutes: 99 });
    const day = meter({ rule: "vacation_daily_cap", date: "2026-12-19", remainingMinutes: 10 });
    const nearest = (caps: Meter[]) =>
      nearestLimit({ ...check, busiestAfter: { ...busiest, caps } });
    expect(nearest([week, classDays, day])).toMatchObject({
      rule: "standard_class_day_cap",
      windowStart: busiest.start,
      windowEnd: busiest.end,
    });
    expect(nearest([week, day])).toMatchObject({ rule: week.rule });
    expect(nearest([day])).toMatchObject({ rule: busiest.binding.rule });
  });

  it("asks about the longest safe length on a quarter of an hour", () => {
    const asked = { date: "2026-12-29", start: "17:00", end: "22:30", breakMinutes: 30 };
    const shorter = (maxSafeMinutes: number, extra = {}) =>
      shorterQuestion(asked, checkOf(300, { maxSafeMinutes, ...extra }))?.end;
    expect(shorter(224)).toBe("21:00"); // 3h 30m of work and the break
    expect(shorter(225)).toBe("21:15");
    expect(shorter(60)).toBe("18:30");
    expect(shorter(59)).toBeUndefined(); // too short to be a shift
    expect(shorter(300)).toBeUndefined(); // not shorter
    expect(
      shorter(200, {
        overlaps: [{ id: "s", jobId: "j", date: "2026-12-29", start: "17:00", end: "18:00" }],
      }),
    ).toBeUndefined();
  });
});

describe("the last shift", () => {
  const shift = (id: string, jobId: string, date: string, start: string) =>
    ({ id, jobId, date, start }) as Shift;
  const shifts = [
    shift("old", "a", "2026-12-20", "17:00"),
    shift("new", "a", "2026-12-28", "17:00"),
    shift("coming", "a", "2026-12-28", "23:00"),
    shift("other", "b", "2026-12-27", "09:00"),
  ];

  it("is the newest that has begun, of the job if one is given", () => {
    expect(lastShift(shifts, now)?.id).toBe("new");
    expect(lastShift(shifts, now, "b")?.id).toBe("other");
    expect(lastShift(shifts, now, "c")).toBeUndefined();
  });
});
