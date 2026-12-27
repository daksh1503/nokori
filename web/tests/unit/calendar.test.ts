import { describe, expect, it } from "vitest";

import type { Shift } from "@/lib/api";
import {
  dayDone,
  daysOf,
  isDone,
  minuteAt,
  movePlace,
  rangeOf,
  runs,
  segmentsByDay,
  slotAt,
  slotBetween,
  timeAt,
  type Place,
} from "@/lib/calendar";
import { addDays, monthGrid } from "@/lib/dates";
import { segmentsOn } from "@/lib/track";

const shift = (date: string, start: string, end: string, endsNextDay = false): Shift =>
  ({ id: `${date}-${start}`, jobId: "j1", date, start, end, endsNextDay }) as Shift;

const today = "2026-12-28";

describe("runs: bands across week rows", () => {
  const days = monthGrid("2026-12-01"); // Nov 30 – Jan 10
  const between = (from: string, to: string) => (d: string) =>
    d >= from && d <= to ? "over" : null;

  it.each([
    ["one day", "2026-12-02", "2026-12-02", [[0, 2, 2, true, true]]],
    ["part of a week", "2026-12-01", "2026-12-04", [[0, 1, 4, true, true]]],
    ["a whole week, Monday to Sunday", "2026-12-07", "2026-12-13", [[1, 0, 6, true, true]]],
    [
      "over the end of a week",
      "2026-12-25",
      "2027-01-03",
      [
        [3, 4, 6, true, false],
        [4, 0, 6, false, true],
      ],
    ],
    [
      "Sunday into Monday only",
      "2026-12-13",
      "2026-12-14",
      [
        [1, 6, 6, true, false],
        [2, 0, 0, false, true],
      ],
    ],
    [
      "three rows",
      "2026-12-13",
      "2026-12-21",
      [
        [1, 6, 6, true, false],
        [2, 0, 6, false, false],
        [3, 0, 0, false, true],
      ],
    ],
    ["days of the next month", "2027-01-04", "2027-01-10", [[5, 0, 6, true, true]]],
    ["outside the grid", "2027-02-01", "2027-02-07", []],
  ])("%s", (_, from, to, want) => {
    expect(
      runs(days, between(from, to)).map((r) => [r.row, r.from, r.to, r.starts, r.ends]),
    ).toEqual(want);
  });

  it("keeps two different statuses that touch apart", () => {
    const got = runs(daysOf({ view: "week", anchor: "2026-12-28" }), (d) =>
      d < "2026-12-31" ? "caution" : "over",
    );
    expect(got).toEqual([
      { value: "caution", row: 0, from: 0, to: 2, starts: true, ends: true },
      { value: "over", row: 0, from: 3, to: 6, starts: true, ends: true },
    ]);
  });
});

describe("overnight pieces", () => {
  it.each([
    ["ends in the evening", shift("2027-01-02", "17:00", "22:00"), [[1020, 1320]], []],
    ["ends at exactly midnight", shift("2027-01-02", "20:00", "00:00", true), [[1200, 1440]], []],
    [
      "one minute past midnight",
      shift("2027-01-02", "20:00", "00:01", true),
      [[1200, 1440]],
      [[0, 1]],
    ],
    ["a night shift", shift("2027-01-02", "20:00", "01:30", true), [[1200, 1440]], [[0, 90]]],
    ["starts at midnight", shift("2027-01-02", "00:00", "05:00"), [[0, 300]], []],
  ])("%s", (_, s, first, next) => {
    const byDay = segmentsByDay([s], ["2027-01-02", "2027-01-03"]);
    const of = (d: string) => byDay.get(d)!.map((x) => [x.from, x.to]);
    expect(of("2027-01-02")).toEqual(first);
    expect(of("2027-01-03")).toEqual(next);
  });

  it("loads the day before the grid, for a night shift carrying on into it", () => {
    const { from, to, shiftsFrom } = rangeOf("2027-01-15");
    expect([shiftsFrom, from, to]).toEqual(["2026-12-27", "2026-12-28", "2027-02-07"]);
  });

  it("covers the week around any day of the month, so weeks need no new data", () => {
    for (let d = "2027-01-01"; d <= "2027-01-31"; d = addDays(d, 1)) {
      const { from, to } = rangeOf(d);
      const week = daysOf({ view: "week", anchor: d });
      expect(week[0]! >= from && week[6]! <= to).toBe(true);
    }
  });
});

describe("planned or worked", () => {
  it.each([
    ["yesterday", shift("2026-12-27", "09:00", "13:00"), 0, true],
    ["today, one minute before the end", shift(today, "09:00", "13:00"), 779, false],
    ["today, exactly at the end", shift(today, "09:00", "13:00"), 780, true],
    ["tomorrow", shift("2026-12-29", "09:00", "13:00"), 1439, false],
    ["last night, still on", shift("2026-12-27", "20:00", "01:30", true), 89, false],
    ["last night, over", shift("2026-12-27", "20:00", "01:30", true), 90, true],
    ["until midnight, late in the day", shift(today, "20:00", "00:00", true), 1439, false],
    ["until midnight, a day later", shift("2026-12-27", "20:00", "00:00", true), 0, true],
  ])("shift: %s", (_, s, minute, want) => {
    expect(isDone(s, today, minute)).toBe(want);
  });

  it.each([
    ["a past day", "2026-12-27", 0, true],
    ["a coming day", "2026-12-29", 1439, false],
    ["today with a shift to go", today, 1319, false],
    ["today, all done", today, 1320, true],
  ])("day: %s", (_, date, minute, want) => {
    const s = shift(date, "17:00", "22:00");
    expect(dayDone(date, segmentsOn([s], date), today, minute)).toBe(want);
  });
});

describe("empty time", () => {
  const busy = segmentsOn([shift(today, "09:00", "13:00"), shift(today, "17:15", "22:00")], today);

  it.each([
    [0, "00:00"],
    [1050, "17:30"],
    [1440, "00:00"],
  ])("timeAt(%i) is %s", (minute, want) => expect(timeAt(minute)).toBe(want));

  it.each([
    [0, 0],
    [350, 840],
    [359, 840],
    [600, 1410], // the very bottom is still today
    [-5, 0],
  ])("a point %i px down a 600 px day is minute %i", (y, want) =>
    expect(minuteAt(y, 600, 30)).toBe(want),
  );

  it("survives a day that isn't laid out yet", () => expect(minuteAt(10, 0, 30)).toBe(0));

  it.each([
    ["four hours when there is room", 0, { from: 0, to: 240 }],
    ["up to the next shift", 420, { from: 420, to: 540 }],
    ["right after a shift", 780, { from: 780, to: 1020 }],
    ["up to a shift that starts between steps", 960, { from: 960, to: 1035 }],
    ["to midnight and no further", 1320, { from: 1320, to: 1440 }],
    ["nothing on a shift", 600, null],
    ["nothing where a shift is about to start", 1020, null],
  ])("a click gives %s", (_, minute, want) => {
    expect(slotAt(minute, busy, 30)).toEqual(want);
  });

  it.each([
    ["downwards", 780, 900, { from: 780, to: 930 }],
    ["upwards", 900, 810, { from: 810, to: 930 }],
    ["into the shift below", 840, 1200, { from: 840, to: 1035 }],
    ["into the shift above", 840, 600, { from: 780, to: 870 }],
    ["to the end of the day", 1320, 1410, { from: 1320, to: 1440 }],
  ])("a drag %s", (_, a, b, want) => {
    expect(slotBetween(a, b, busy, 30)).toEqual(want);
  });
});

describe("moving around", () => {
  const month: Place = { view: "month", anchor: today, selected: today };
  const week: Place = { ...month, view: "week" };

  it("next month selects its first day; this month selects today", () => {
    const jan = movePlace(month, { type: "by", periods: 1 }, today);
    expect(jan).toMatchObject({ anchor: "2027-01-01", selected: "2027-01-01" });
    expect(movePlace(jan, { type: "by", periods: -1 }, today).selected).toBe(today);
  });

  it("weeks keep the weekday", () => {
    expect(movePlace(week, { type: "by", periods: 1 }, today).selected).toBe("2027-01-04");
  });

  it("selecting a neighbouring month's day on screen keeps the month", () => {
    const p = movePlace(month, { type: "select", date: "2027-01-07" }, today);
    expect(p).toMatchObject({ anchor: today, selected: "2027-01-07" });
  });

  it("selecting a day that isn't on screen goes there", () => {
    const p = movePlace(month, { type: "select", date: "2027-01-11" }, today);
    expect(p).toMatchObject({ anchor: "2027-01-11", selected: "2027-01-11" });
  });

  it("the other view opens on the selected day", () => {
    const p = movePlace(
      { ...month, selected: "2027-01-07" },
      { type: "view", view: "week" },
      today,
    );
    expect(p).toEqual({ view: "week", anchor: "2027-01-07", selected: "2027-01-07" });
  });
});
