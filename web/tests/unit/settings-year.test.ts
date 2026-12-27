import { describe, expect, it } from "vitest";

import { academicYear, monthsOf, placeIn, whenIs, yearsToShow } from "@/components/settings/year";

const period = (startDate: string, endDate: string) => ({ startDate, endDate });

describe("academic year", () => {
  it.each([
    ["2026-12-28", "2026-04-01"],
    ["2027-03-31", "2026-04-01"], // last day
    ["2027-04-01", "2027-04-01"], // first day of the next
    ["2027-01-01", "2026-04-01"],
  ])("%s is in the year from %s", (date, want) => expect(academicYear(date)).toBe(want));

  it("runs from April to March", () => {
    const months = monthsOf("2026-04-01");
    expect([months.length, months[0], months[11]]).toEqual([12, "2026-04-01", "2027-03-01"]);
  });

  it.each([
    ["no periods", [], 1],
    ["ends on 31 March", [period("2027-02-01", "2027-03-31")], 1],
    ["runs into April", [period("2027-02-01", "2027-04-01")], 2],
    ["already over", [period("2026-02-01", "2026-03-31")], 1],
  ])("%s: shows %#", (_, periods, count) =>
    expect(yearsToShow("2026-12-28", periods)).toHaveLength(count as number),
  );
});

describe("placing a period", () => {
  const start = "2026-04-01"; // 365 days
  it.each([
    ["the whole year", "2026-04-01", "2027-03-31", 0, 100],
    ["the first day", "2026-04-01", "2026-04-01", 0, 100 / 365],
    ["the last day", "2027-03-31", "2027-03-31", (364 / 365) * 100, 100 / 365],
    ["cut at the start", "2026-03-01", "2026-04-02", 0, 200 / 365],
    ["cut at the end", "2027-03-31", "2027-05-01", (364 / 365) * 100, 100 / 365],
  ])("%s", (_, from, to, left, width) => {
    const at = placeIn(start, from, to)!;
    expect(at.left).toBeCloseTo(left, 6);
    expect(at.width).toBeCloseTo(width, 6);
  });

  it("counts 29 February", () => {
    expect(placeIn("2027-04-01", "2028-02-29", "2028-02-29")!.width).toBeCloseTo(100 / 366, 6);
  });

  it.each([
    ["before", "2026-01-01", "2026-03-31"],
    ["after", "2027-04-01", "2027-04-30"],
    ["backwards", "2026-08-10", "2026-08-01"],
  ])("%s the year: nothing", (_, from, to) => expect(placeIn(start, from, to)).toBeNull());
});

describe("when a period is", () => {
  const p = period("2027-01-18", "2027-02-16");
  it.each([
    ["2027-01-17", { kind: "future", days: 1 }],
    ["2027-01-18", { kind: "now" }],
    ["2027-02-16", { kind: "now" }],
    ["2027-02-17", { kind: "past" }],
  ])("on %s", (today, want) => expect(whenIs(today, p)).toEqual(want));
});
