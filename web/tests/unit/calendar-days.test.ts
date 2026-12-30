import { describe, expect, it } from "vitest";

import {
  askedStretch,
  firstWeek,
  joinAnswers,
  questionsFor,
  removedAfter,
} from "@/components/calendar/days";
import type { Meter, OverStretch, Shift } from "@/lib/api";
import { addDays, daysBetween } from "@/lib/dates";

const meter = (remainingMinutes: number): Meter => ({
  rule: "class_window_cap",
  usedMinutes: 1680 - remainingMinutes,
  capMinutes: 1680,
  remainingMinutes,
  bufferLeftMinutes: remainingMinutes - 60,
  status: remainingMinutes < 0 ? "over" : "ok",
});
const stretch = (from: string, to: string, remaining: number): OverStretch =>
  ({ from, to, worst: meter(remaining), worstFrom: from, worstTo: to }) as OverStretch;
const shift = (id: string, startAt: string): Shift => ({ id, jobId: "j", startAt }) as Shift;

describe("the questions for a range of days", () => {
  it.each([61, 62, 63, 130])("covers %i days once, at most 62 at a time", (count) => {
    const from = "2026-12-21";
    const to = addDays(from, count - 1);
    const asked = questionsFor({ from, to });
    expect(asked.length > 1).toBe(count > 62);
    expect(asked[0]!.from).toBe(from);
    expect(asked.at(-1)!.to).toBe(to);
    for (const q of asked) expect(daysBetween(q.from, q.to)).toBeLessThan(62);
    asked.slice(1).forEach((q, i) => expect(q.from).toBe(addDays(asked[i]!.to, 1)));
  });
});

describe("answers put together", () => {
  it("makes one stretch of the two halves, with the worse amount as it was sent", () => {
    const { over } = joinAnswers([
      { days: [], over: [stretch("2027-01-04", "2027-01-08", -60)] },
      { days: [], over: [stretch("2027-01-08", "2027-01-12", -90)] },
    ]);
    expect(over).toHaveLength(1);
    expect(over[0]).toMatchObject({ from: "2027-01-04", to: "2027-01-12" });
    expect(over[0]!.worst.remainingMinutes).toBe(-90);
  });

  it("keeps stretches apart that do not meet", () => {
    const over = [
      stretch("2027-01-04", "2027-01-05", -60),
      stretch("2027-01-11", "2027-01-12", -60),
    ];
    expect(joinAnswers([{ days: [], over }]).over).toEqual(over);
  });

  it("puts the first problem first", () => {
    const week = stretch("2027-02-19", "2027-02-25", -120);
    const day = stretch("2027-02-07", "2027-02-07", -60);
    expect(joinAnswers([{ days: [], over: [week, day] }]).over).toEqual([day, week]);
  });
});

describe("the stretch a link asks for", () => {
  const week = stretch("2027-02-07", "2027-02-13", -300);
  const day = stretch("2027-02-07", "2027-02-07", -60);
  const over = [week, day];

  it("is the one with both its days, when two begin on the same day", () => {
    expect(askedStretch(over, "2027-02-07", "2027-02-13")).toBe(week);
    expect(askedStretch(over, "2027-02-07", "2027-02-07")).toBe(day);
  });
  it("is one that holds the day, when the dates have changed since", () => {
    expect(askedStretch(over, "2027-02-09", "2027-02-15")).toBe(week);
    expect(askedStretch(over, "2027-02-09", null)).toBe(week);
    expect(askedStretch(over, "2027-02-14", null)).toBeUndefined();
  });
});

describe("the first week on the map", () => {
  it("is the week of the day", () => expect(firstWeek("2027-01-07", [], null)).toBe("2027-01-04"));
  it("goes back to where the trouble of that day began", () =>
    expect(firstWeek("2027-01-05", [stretch("2026-12-30", "2027-01-06", -60)], null)).toBe(
      "2026-12-28",
    ));
});

describe("the shifts given up", () => {
  const a = shift("1", "2027-01-07T00:00:00Z");
  it("takes a shift out again when Undo brings it back under a new id", () => {
    const removed = removedAfter([], { kind: "removed", shift: a, at: 1 });
    expect(removed).toEqual([a]);
    expect(removedAfter(removed, { kind: "added", shift: { ...a, id: "2" }, at: 2 })).toEqual([]);
  });
});
