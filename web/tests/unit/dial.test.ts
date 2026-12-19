import { describe, expect, it } from "vitest";

import type { Meter, OutlookDay, Shift, Status } from "@/lib/api";
import {
  WEEK_HOURS,
  arcLength,
  arcPath,
  dialAngle,
  hourOf,
  polar,
  shiftSpans,
  trainStop,
} from "@/lib/dial";

const shift = (
  id: string,
  date: string,
  start: string,
  end: string,
  endsNextDay = false,
): Shift => ({
  id,
  jobId: "j1",
  branchId: null,
  date,
  start,
  end,
  endsNextDay,
  breakMinutes: 0,
  workedMinutes: 0,
  startAt: "",
  endAt: "",
  source: "manual",
  note: "",
  createdAt: "",
  updatedAt: "",
});

describe("hourOf", () => {
  it.each([
    ["00:00", 0],
    ["09:15", 9.25],
    ["17:30", 17.5],
    ["23:59", 23 + 59 / 60],
  ])("%s is %f", (t, h) => {
    expect(hourOf(t)).toBeCloseTo(h, 6);
  });
});

describe("shiftSpans", () => {
  const from = "2026-12-19";

  it("places shifts in hours from the first midnight", () => {
    expect(shiftSpans([shift("a", "2026-12-19", "17:00", "22:00")], from)).toEqual([
      { id: "a", jobId: "j1", start: 17, end: 22 },
    ]);
    expect(shiftSpans([shift("b", "2026-12-20", "09:30", "13:00")], from)).toEqual([
      { id: "b", jobId: "j1", start: 33.5, end: 37 },
    ]);
  });

  it("keeps a shift past midnight in one piece", () => {
    expect(shiftSpans([shift("c", "2026-12-24", "20:00", "01:30", true)], from)).toEqual([
      { id: "c", jobId: "j1", start: 140, end: 145.5 },
    ]);
  });

  it("cuts a night shift on the 7th day at the end of the dial", () => {
    const [s] = shiftSpans([shift("d", "2026-12-25", "22:00", "06:00", true)], from);
    expect(s).toEqual({ id: "d", jobId: "j1", start: 166, end: WEEK_HOURS });
  });

  it("keeps the part of last night's shift that runs into today", () => {
    const [s] = shiftSpans([shift("e", "2026-12-18", "22:00", "02:00", true)], from);
    expect(s).toEqual({ id: "e", jobId: "j1", start: 0, end: 2 });
  });

  it("drops shifts entirely outside the 7 days, including one ending exactly at midnight", () => {
    expect(
      shiftSpans(
        [
          shift("f", "2026-12-18", "10:00", "14:00"),
          shift("g", "2026-12-18", "20:00", "00:00", true),
          shift("h", "2026-12-26", "00:00", "04:00"),
        ],
        from,
      ),
    ).toEqual([]);
  });

  it("sorts by start time", () => {
    const spans = shiftSpans(
      [
        shift("late", "2026-12-21", "18:00", "22:00"),
        shift("early", "2026-12-19", "09:00", "12:00"),
      ],
      from,
    );
    expect(spans.map((s) => s.id)).toEqual(["early", "late"]);
  });
});

describe("dial geometry", () => {
  it.each([
    [0, -90],
    [42, 0],
    [84, 90],
    [126, 180],
    [168, 270],
  ])("hour %i sits at %i degrees", (h, deg) => {
    expect(dialAngle(h)).toBe(deg);
  });

  it("puts hour 0 at the top and hour 42 on the right", () => {
    expect(polar(160, 160, 100, 0)).toEqual([160, 60]);
    expect(polar(160, 160, 100, 42)).toEqual([260, 160]);
  });

  it("uses the large-arc flag only past half the dial", () => {
    expect(arcPath(160, 160, 100, 0, 84)).toContain(" 0 0 1 ");
    expect(arcPath(160, 160, 100, 0, 84.5)).toContain(" 0 1 1 ");
  });

  it("measures arcs as a share of the circumference", () => {
    expect(arcLength(100, 0, WEEK_HOURS)).toBeCloseTo(2 * Math.PI * 100, 6);
    expect(arcLength(100, 10, 10)).toBe(0);
  });
});

describe("trainStop", () => {
  const meter = (used: number): Meter => {
    const remaining = 1680 - used;
    const status: Status = remaining < 0 ? "over" : remaining <= 90 ? "caution" : "ok";
    return {
      rule: "class_window_cap",
      capMinutes: 1680,
      usedMinutes: used,
      remainingMinutes: remaining,
      bufferLeftMinutes: remaining - 90,
      status,
    };
  };
  const station = (used: number): OutlookDay => ({
    date: "2026-12-25",
    kind: "class",
    minutes: 0,
    windowStart: "2026-12-19",
    window: meter(used),
    binding: meter(used),
  });

  it.each([
    ["every week clear", [600, 600, 600, 600], null],
    ["exactly at the limit is not red", [1680, 1680, 1590, 600], null],
    ["one minute over stops the train", [600, 1681, 600, 600], 1],
    ["the first red signal wins", [600, 1590, 1700, 1800], 2],
  ])("%s", (_, used, want) => {
    expect(trainStop(used.map(station))).toBe(want);
  });
});
