import { describe, expect, it } from "vitest";

import type { Meter, OutlookDay, Shift, Status } from "@/lib/api";
import { addDays } from "@/lib/dates";
import {
  blankDays,
  blankOutlook,
  clampIndex,
  columnDate,
  firstFreeDay,
  level,
  LIMIT_AT,
  nextShift,
  startIndex,
  weekOf,
} from "@/lib/rolling";

const meter = (used: number, cap = 1680): Meter => {
  const remaining = cap - used;
  const status: Status = remaining < 0 ? "over" : remaining <= 90 ? "caution" : "ok";
  return {
    rule: "class_window_cap",
    capMinutes: cap,
    usedMinutes: used,
    remainingMinutes: remaining,
    bufferLeftMinutes: remaining - 90,
    status,
  };
};
/** 28 days whose 7-day windows hold `used(i)` minutes. */
const outlook = (used: (i: number) => number): OutlookDay[] =>
  Array.from({ length: 28 }, (_, i) => {
    const date = addDays("2026-12-28", i);
    return {
      date,
      kind: "class",
      minutes: 0,
      windowStart: addDays(date, -6),
      window: meter(used(i)),
      binding: meter(used(i)),
    };
  });

describe("columnDate", () => {
  it.each([
    [0, "2026-12-22"],
    [6, "2026-12-28"],
    [10, "2027-01-01"],
    [33, "2027-01-24"],
  ])("puts column %i on %s", (column, date) => {
    expect(
      columnDate(
        outlook(() => 0),
        column,
      ),
    ).toBe(date);
  });
});

describe("startIndex", () => {
  const status = (used: (i: number) => number) => {
    const days = outlook(used);
    return days[startIndex(days)]!.binding.status;
  };
  it("opens on a week one minute over, even when a later one is worse", () => {
    const days = outlook((i) => (i === 9 ? 1681 : i >= 20 ? 1900 : 600));
    const at = startIndex(days);
    expect(days[at]!.binding.status).toBe("over");
    expect(at).toBeLessThan(20);
  });
  it("treats exactly the limit as tight, not over", () => {
    expect(status((i) => (i === 9 ? 1680 : 600))).toBe("caution");
  });
  it("opens on the fullest week when all are clear", () => {
    const days = outlook((i) => (i === 13 ? 1500 : 600));
    expect(days[startIndex(days)]!.window.usedMinutes).toBe(1500);
  });
  it("always gives a day that exists", () => {
    expect(startIndex(outlook(() => 0))).toBeGreaterThanOrEqual(0);
  });
});

describe("clampIndex", () => {
  it.each([
    [-3, 0],
    [0, 0],
    [12.4, 12.4],
    [27, 27],
    [40, 27],
  ])("keeps %d inside 28 windows", (i, want) => expect(clampIndex(i, 28)).toBe(want));
});

describe("level", () => {
  const at = (used: number, cap = 1680) =>
    level({ ...outlook(() => 0)[0]!, window: meter(used, cap) });
  it("draws exactly the limit on the limit line", () => expect(at(1680)).toBe(LIMIT_AT));
  it("draws one minute over above it, one under below it", () => {
    expect(at(1681)).toBeGreaterThan(LIMIT_AT);
    expect(at(1679)).toBeLessThan(LIMIT_AT);
  });
  it("shows one minute over as a clear step, not a hair above the line", () => {
    expect(at(1681) - at(1680)).toBeGreaterThan(0.1);
  });
  it("stays on the chart", () => {
    expect(at(0)).toBe(0);
    expect(at(9999)).toBe(1);
    expect(at(60, 0)).toBe(0);
  });
});

describe("weekOf", () => {
  it.each([
    [0, "2026-12-28", "2027-01-03"],
    [3, "2027-01-18", "2027-01-24"],
  ])("week %i", (week, from, to) => {
    expect(
      weekOf(
        outlook(() => 0),
        week,
      ),
    ).toEqual({ from, to });
  });
});

describe("the frame before the figures", () => {
  it("has the days the real one will have, and claims no hours", () => {
    const real = outlook(() => 600);
    const blank = blankOutlook("2026-12-28");
    expect(blank.map((d) => [d.date, d.windowStart])).toEqual(
      real.map((d) => [d.date, d.windowStart]),
    );
    expect(blank.every((d) => d.minutes === 0 && level(d) === 0)).toBe(true);
    expect(blankDays("2026-12-28").map((d) => d.date)).toEqual(real.slice(0, 7).map((d) => d.date));
  });
});

describe("firstFreeDay", () => {
  const evening = { from: 1020, to: 1320 };
  const on = (date: string, start: string, end: string, endsNextDay = false) =>
    ({ id: date + start, date, start, end, endsNextDay }) as Shift;
  const at = (shifts: Shift[], now = 600) => firstFreeDay(shifts, "2026-12-28", now, evening);
  it.each<[string, Shift[], number, string]>([
    ["today, when nothing is in the way", [], 600, "2026-12-28"],
    ["today, one minute before it starts", [], 1019, "2026-12-28"],
    ["tomorrow, once it has started", [], 1020, "2026-12-29"],
    ["a shift ending as it starts", [on("2026-12-28", "12:00", "17:00")], 600, "2026-12-28"],
    ["one minute of overlap", [on("2026-12-28", "12:00", "17:01")], 600, "2026-12-29"],
    ["a shift starting as it ends", [on("2026-12-28", "22:00", "23:00")], 600, "2026-12-28"],
    [
      "two busy days in a row",
      [on("2026-12-28", "18:00", "23:00"), on("2026-12-29", "20:00", "01:00", true)],
      600,
      "2026-12-30",
    ],
  ])("%s", (_, shifts, now, want) => expect(at(shifts, now)).toBe(want));
  it("falls back to today when every day is taken", () => {
    const all = Array.from({ length: 28 }, (_, i) =>
      on(addDays("2026-12-28", i), "17:00", "22:00"),
    );
    expect(at(all)).toBe("2026-12-28");
  });
});

describe("nextShift", () => {
  const shift = (id: string, startAt: string, endAt: string) => ({ id, startAt, endAt }) as Shift;
  const list = [
    shift("later", "2026-12-30T09:00:00Z", "2026-12-30T13:00:00Z"),
    shift("now", "2026-12-28T08:00:00Z", "2026-12-28T13:00:00Z"),
    shift("done", "2026-12-26T08:00:00Z", "2026-12-26T13:00:00Z"),
  ];
  it.each([
    ["before it starts", "2026-12-28T07:59:00Z", "now"],
    ["one minute before it ends", "2026-12-28T12:59:00Z", "now"],
    ["the moment it ends", "2026-12-28T13:00:00Z", "later"],
    ["after the last one", "2026-12-31T00:00:00Z", undefined],
  ])("%s", (_, now, want) => expect(nextShift(list, Date.parse(now))?.id).toBe(want));
});
