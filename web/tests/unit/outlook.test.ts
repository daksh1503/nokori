import { describe, expect, it } from "vitest";

import type { OutlookDay } from "@/lib/api";
import { barParts, chartMax, tightestIndex } from "@/lib/outlook";

// 28h cap, 1h 30m buffer: the buffer starts at 26h 30m (1590 minutes).
describe("barParts", () => {
  it.each([
    ["empty", 0, { under: 0, inBuffer: 0, over: 0 }],
    ["one minute before the buffer", 1589, { under: 1589, inBuffer: 0, over: 0 }],
    ["exactly at the buffer", 1590, { under: 1590, inBuffer: 0, over: 0 }],
    ["one minute into the buffer", 1591, { under: 1590, inBuffer: 1, over: 0 }],
    ["exactly at the limit", 1680, { under: 1590, inBuffer: 90, over: 0 }],
    ["one minute over", 1681, { under: 1590, inBuffer: 90, over: 1 }],
    ["negative is drawn as empty", -5, { under: 0, inBuffer: 0, over: 0 }],
  ])("%s", (_, used, want) => {
    const parts = barParts(used, 1680, 90);
    expect(parts).toEqual(want);
    expect(parts.under + parts.inBuffer + parts.over).toBe(Math.max(0, used));
  });

  it("handles a buffer as big as the cap", () => {
    expect(barParts(100, 60, 90)).toEqual({ under: 0, inBuffer: 60, over: 40 });
  });
});

const day = (date: string, used: number, cap = 1680): OutlookDay => {
  const m = {
    rule: "class_window_cap" as const,
    capMinutes: cap,
    usedMinutes: used,
    remainingMinutes: cap - used,
    bufferLeftMinutes: cap - used - 90,
    status: "ok" as const,
  };
  return { date, kind: "class", minutes: 0, windowStart: date, window: m, binding: m };
};

describe("outlook helpers", () => {
  it("scales the chart above the highest cap or total", () => {
    expect(chartMax([day("2026-12-19", 600), day("2026-12-20", 1000)])).toBeCloseTo(1680 * 1.1);
    expect(chartMax([day("2026-12-19", 2000)])).toBeCloseTo(2200);
    expect(chartMax([day("2026-12-19", 0, 2400)])).toBeCloseTo(2640); // a 40h vacation week
  });

  it("opens on the day with the least room left, the earliest on a tie", () => {
    const days = [day("a", 100), day("b", 1681), day("c", 1681), day("d", 1500)];
    expect(tightestIndex(days)).toBe(1);
    expect(tightestIndex([day("a", 0)])).toBe(0);
  });
});
