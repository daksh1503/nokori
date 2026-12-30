import { describe, expect, it } from "vitest";

import {
  SAMPLE_ASKS,
  SAMPLE_DAYS,
  SAMPLE_TODAY,
  SAMPLE_WINDOWS,
} from "@/components/landing/sample";
import {
  FRAME_DAYS,
  frameLeft,
  glide,
  streetLayout,
  streetShift,
} from "@/components/landing/street-layout";
import { verdictOf } from "@/components/check/question";
import { addDays } from "@/lib/dates";

import recorded from "./landing-sample.recorded.json";

/** The page shows a window without the list of its days. */
const withoutDays = <T extends { days: unknown }>(w: T) => ({ ...w, days: [] });

describe("the sample of the landing page is what the rules engine said", () => {
  it("has the engine's total for every 7 days", () => {
    expect(SAMPLE_WINDOWS).toEqual(
      recorded.outlook.map(({ windowStart, date, window }) => ({ windowStart, date, window })),
    );
  });

  it("has every 7 days in a row that lie in the two weeks", () => {
    const starts = SAMPLE_DAYS.slice(0, SAMPLE_DAYS.length - FRAME_DAYS + 1).map((d) => d.date);
    expect(SAMPLE_WINDOWS.map((w) => w.windowStart)).toEqual(starts);
    for (const w of SAMPLE_WINDOWS) expect(w.date).toBe(addDays(w.windowStart, FRAME_DAYS - 1));
  });

  it("shows days that add up to those totals", () => {
    for (const w of SAMPLE_WINDOWS) {
      const days = SAMPLE_DAYS.filter((d) => d.date >= w.windowStart && d.date <= w.date);
      expect(days.reduce((sum, d) => sum + d.minutes, 0)).toBe(w.window.usedMinutes);
    }
  });

  it("goes just past the limit in the middle and not at the ends", () => {
    const statuses = SAMPLE_WINDOWS.map((w) => w.window.status);
    expect(statuses).toEqual(["ok", "ok", "caution", "over", "over", "over", "caution", "ok"]);
  });

  it("has the engine's day for the lunch box", () => {
    expect(SAMPLE_TODAY).toEqual(recorded.today);
  });

  it("has the engine's answers to the manager's questions", () => {
    expect(SAMPLE_ASKS.map((a) => a.check)).toEqual(
      recorded.asks.map((check) => ({
        ...check,
        busiestBefore: withoutDays(check.busiestBefore),
        busiestAfter: withoutDays(check.busiestAfter),
      })),
    );
    expect(SAMPLE_ASKS.map((a) => verdictOf(a.check))).toEqual(["no", "yes", "risky"]);
  });
});

describe("the street of days", () => {
  it.each([107, 130, 195, 256])(
    "keeps the frame in place on a narrow screen of %i dots",
    (width) => {
      const layout = streetLayout({ width }, 14);
      expect(layout.fits).toBe(false);
      expect(layout.cell * FRAME_DAYS).toBeLessThanOrEqual(width);
      expect(frameLeft(layout, 3)).toBe(layout.left);
      expect(streetShift(layout, 2)).toBe(layout.cell * 2);
    },
  );

  it.each([427, 480, 640])("walks the frame over all days on a wide screen of %i dots", (width) => {
    const layout = streetLayout({ width }, 14);
    expect(layout.fits).toBe(true);
    expect(layout.left + layout.cell * 14).toBeLessThanOrEqual(width);
    expect(frameLeft(layout, 7)).toBe(layout.left + 7 * layout.cell);
    expect(streetShift(layout, 7)).toBe(0);
  });

  it("glides to the day, and is there at once without movement", () => {
    expect(glide(0, 1, 0.1, true)).toBe(1);
    expect(glide(0.99, 1, 0.1, false)).toBe(1);
    const part = glide(0, 1, 0.05, false);
    expect(part).toBeGreaterThan(0);
    expect(part).toBeLessThan(1);
  });
});
