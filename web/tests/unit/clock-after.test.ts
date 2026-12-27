import { describe, expect, it } from "vitest";

import { clockAfter } from "@/lib/clock";
import { isValidDate } from "@/lib/dates";

describe("clockAfter", () => {
  it.each([
    ["a plain evening", "2026-12-28", "17:00", 300, "Asia/Tokyo", 22 * 60],
    ["past midnight", "2026-12-28", "22:00", 360, "Asia/Tokyo", 28 * 60],
    ["nothing", "2026-12-28", "17:00", 0, "Asia/Tokyo", 17 * 60],
    // New York, clocks back at 02:00 on Nov 7 2027: the night has 25 hours.
    ["the night clocks go back", "2027-11-06", "22:00", 360, "America/New_York", 27 * 60],
    ["ending before they go back", "2027-11-06", "22:00", 179, "America/New_York", 24 * 60 + 59],
    // Clocks forward at 02:00 on Mar 14 2027: the night has 23 hours.
    ["the night clocks go forward", "2027-03-13", "22:00", 360, "America/New_York", 29 * 60],
    ["ending just before they go forward", "2027-03-13", "22:00", 239, "America/New_York", 1559],
    ["the night before nothing changes", "2027-11-05", "22:00", 360, "America/New_York", 28 * 60],
  ])("%s", (_, date, start, minutes, zone, expected) => {
    expect(clockAfter(date, start, minutes, zone)).toBe(expected);
  });
});

describe("isValidDate", () => {
  it.each([
    ["2026-12-28", true],
    ["2028-02-29", true],
    ["2027-02-29", false],
    ["2026-13-01", false],
    ["20266-12-28", false],
    ["0020-12-28", false],
    ["", false],
  ])("%s → %s", (d, ok) => {
    expect(isValidDate(d)).toBe(ok);
  });
});
