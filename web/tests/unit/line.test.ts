import { describe, expect, it } from "vitest";

import type { Meter, OutlookDay, Status } from "@/lib/api";
import { dotHours, fillPercent, stationMeter, stations } from "@/lib/line";

const cap = 1680;
const meter = (used: number, buffer = 90): Meter => {
  const remaining = cap - used;
  const status: Status = remaining < 0 ? "over" : remaining <= buffer ? "caution" : "ok";
  return {
    rule: "class_window_cap",
    capMinutes: cap,
    usedMinutes: used,
    remainingMinutes: remaining,
    bufferLeftMinutes: remaining - buffer,
    status,
  };
};
const day = (i: number, used: number): OutlookDay => ({
  date: `2026-12-${String(i + 1).padStart(2, "0")}`,
  kind: "class",
  minutes: 0,
  windowStart: "2026-12-01",
  window: meter(used),
  binding: meter(used),
});

describe("stations", () => {
  it("picks one window per 7 days", () => {
    const days = Array.from({ length: 28 }, (_, i) => day(i, 600));
    expect(stations(days)).toHaveLength(4);
  });

  it("picks the window with the least room in each block", () => {
    const used = Array.from({ length: 28 }, () => 600);
    used[3] = 1589; // ok, 91 left
    used[10] = 1590; // exactly at the buffer: caution
    used[20] = 1680; // exactly at the limit
    used[22] = 1681; // one minute over, in the 4th block
    const s = stations(used.map((u, i) => day(i, u)));
    expect(s.map((d) => d.binding.usedMinutes)).toEqual([1589, 1590, 1680, 1681]);
    expect(s.map((d) => d.binding.status)).toEqual(["ok", "caution", "caution", "over"]);
  });

  it("never hides an over window between stations", () => {
    const used = Array.from({ length: 28 }, () => 1000);
    used[13] = 1700; // last day of block 2
    const s = stations(used.map((u, i) => day(i, u)));
    expect(s[1]!.binding.status).toBe("over");
  });

  it("takes the earliest window on a tie", () => {
    const s = stations(Array.from({ length: 7 }, (_, i) => day(i, 900)));
    expect(s[0]!.date).toBe("2026-12-01");
  });

  it("handles a short outlook", () => {
    expect(stations(Array.from({ length: 10 }, (_, i) => day(i, 0)))).toHaveLength(2);
    expect(stations([])).toEqual([]);
  });
});

describe("vacation weeks", () => {
  const daily = (used: number): Meter => {
    const remaining = 480 - used;
    return {
      rule: "vacation_daily_cap",
      date: "2027-01-05",
      capMinutes: 480,
      usedMinutes: used,
      remainingMinutes: remaining,
      bufferLeftMinutes: remaining - 90,
      status: remaining < 0 ? "over" : remaining <= 90 ? "caution" : "ok",
    };
  };
  const vac = (i: number, weekUsed: number, dayUsed: number): OutlookDay => ({
    ...day(i, 0),
    kind: "vacation",
    window: { ...meter(weekUsed), capMinutes: 2400, remainingMinutes: 2400 - weekUsed },
    binding: daily(dayUsed),
  });

  it("shows the 40h week, not the 8h day, while the day is ok", () => {
    const m = stationMeter(vac(0, 0, 0));
    expect(m.capMinutes).toBe(2400);
  });

  it.each([
    [389, "ok", 2400], // 1h31m left: still ok, so the week is shown
    [390, "caution", 480], // exactly at the 1h30m buffer: the day is the story
    [480, "caution", 480], // exactly at the 8h limit
    [481, "over", 480], // one minute over
  ])("a %i-minute day is %s and shows the %i-minute cap", (used, status, cap) => {
    const m = stationMeter(vac(0, 600, used));
    expect(m.status).toBe(status);
    expect(m.capMinutes).toBe(cap);
  });

  it("prefers a day over the 8h limit to a fuller but legal week", () => {
    const block = [
      vac(0, 2000, 300),
      vac(1, 900, 481),
      ...Array.from({ length: 5 }, (_, i) => vac(i + 2, 1000, 0)),
    ];
    expect(stations(block)[0]!.binding.status).toBe("over");
  });
});

describe("dotHours", () => {
  it.each([
    [0, 0],
    [1619, 26], // 26h59
    [1620, 27],
    [1680, 28], // exactly at the limit
    [1681, 29], // one minute over rounds up
    [1740, 29],
  ])("%i minutes → %i", (used, hours) => {
    expect(dotHours(meter(used))).toBe(hours);
  });
});

describe("fillPercent", () => {
  it.each([
    [0, 0],
    [840, 50],
    [1680, 100],
    [1681, 100],
    [-5, 0],
  ])("%i minutes → %i%%", (used, pct) => {
    expect(fillPercent(meter(used))).toBe(pct);
  });

  it("is empty with no cap", () => {
    expect(fillPercent({ ...meter(10), capMinutes: 0 })).toBe(0);
  });
});
