import { describe, expect, it } from "vitest";

import type { Shift } from "@/lib/api";
import { JOB_COLORS } from "@/components/settings/job-colors";
import { glow, minuteOf, pct, segmentsOn } from "@/lib/track";

const shift = (id: string, date: string, start: string, end: string) =>
  ({ id, jobId: "j", date, start, end, endsNextDay: end <= start }) as Shift;

describe("segmentsOn", () => {
  const cases: [string, Shift, string, [number, number, boolean, boolean][]][] = [
    [
      "a day shift",
      shift("a", "2026-12-28", "17:00", "22:00"),
      "2026-12-28",
      [[1020, 1320, false, false]],
    ],
    [
      "the evening of a night shift",
      shift("a", "2026-12-28", "20:00", "01:30"),
      "2026-12-28",
      [[1200, 1440, false, true]],
    ],
    [
      "the morning after it",
      shift("a", "2026-12-28", "20:00", "01:30"),
      "2026-12-29",
      [[0, 90, true, false]],
    ],
    [
      "a shift ending exactly at midnight",
      shift("a", "2026-12-28", "18:00", "00:00"),
      "2026-12-28",
      [[1080, 1440, false, false]],
    ],
    ["nothing the day after that", shift("a", "2026-12-28", "18:00", "00:00"), "2026-12-29", []],
    [
      "one minute past midnight",
      shift("a", "2026-12-28", "18:00", "00:01"),
      "2026-12-29",
      [[0, 1, true, false]],
    ],
    ["a shift on another day", shift("a", "2026-12-25", "09:00", "12:00"), "2026-12-28", []],
    [
      "a night shift across the new year",
      shift("a", "2026-12-31", "22:00", "05:00"),
      "2027-01-01",
      [[0, 300, true, false]],
    ],
  ];
  it.each(cases)("%s", (_, s, date, want) => {
    expect(segmentsOn([s], date).map((x) => [x.from, x.to, x.continued, x.continues])).toEqual(
      want,
    );
  });

  it("puts a day's pieces in time order", () => {
    const list = [
      shift("late", "2026-12-28", "18:00", "22:00"),
      shift("early", "2026-12-28", "09:00", "13:00"),
      shift("night", "2026-12-27", "22:00", "02:00"),
    ];
    expect(segmentsOn(list, "2026-12-28").map((s) => s.shift.id)).toEqual([
      "night",
      "early",
      "late",
    ]);
  });
});

describe("drawing helpers", () => {
  it("places minutes on a 24-hour track", () => {
    expect(minuteOf("17:30")).toBe(1050);
    expect([0, 360, 720, 1440].map(pct)).toEqual(["0%", "25%", "50%", "100%"]);
  });

  it("makes every job colour equally bright, keeping its hue", () => {
    const hue = (c: string) => Number(glow(c).match(/([\d.]+)\)$/)![1]);
    for (const c of ["#0F766E", "#C2410C", "#1D4ED8", "#000080"])
      expect(glow(c)).toMatch(/^oklch\(0\.82 0\.15 /);
    expect(hue("#0F766E")).toBeGreaterThan(170);
    expect(hue("#0F766E")).toBeLessThan(200);
  });

  it("keeps greys and slate near white, not blue", () => {
    for (const c of ["#808080", "#475569"]) expect(glow(c)).toMatch(/^oklch\(0\.9 0\.02 /);
  });

  it("keeps the 8 job colours apart as light", () => {
    const lab = JOB_COLORS.map((c) => {
      const [l, ch, h] = glow(c)
        .match(/[\d.]+/g)!
        .map(Number) as [number, number, number];
      const rad = (h * Math.PI) / 180;
      return [l, ch * Math.cos(rad), ch * Math.sin(rad)] as const;
    });
    for (let i = 0; i < lab.length; i++)
      for (let j = i + 1; j < lab.length; j++) {
        const d = Math.hypot(...lab[i]!.map((v, k) => v - lab[j]![k]!));
        expect(d, `${JOB_COLORS[i]} and ${JOB_COLORS[j]}`).toBeGreaterThan(0.08);
      }
  });
});
