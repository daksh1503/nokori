import { describe, expect, it } from "vitest";

import {
  addDays,
  addMinutesToTime,
  addMonths,
  daysBetween,
  isValidTime,
  monthGrid,
  spanMinutes,
  startOfWeek,
  todayIn,
} from "@/lib/dates";

describe("dates", () => {
  it.each([
    ["2026-12-31", 1, "2027-01-01"],
    ["2027-03-01", -1, "2027-02-28"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-12-18", 0, "2026-12-18"],
  ])("addDays(%s, %i) = %s", (d, n, want) => expect(addDays(d, n)).toBe(want));

  it("counts whole days, also across a European clock change", () => {
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(daysBetween("2026-12-21", "2026-12-15")).toBe(-6);
  });

  it.each([
    ["2026-12-14", "2026-12-14"], // Monday
    ["2026-12-20", "2026-12-14"], // Sunday belongs to the week before
    ["2027-01-01", "2026-12-28"], // across the year
  ])("startOfWeek(%s) = %s", (d, want) => expect(startOfWeek(d)).toBe(want));

  it("lays out a month as 6 Monday-first weeks", () => {
    const grid = monthGrid("2026-12-18");
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe("2026-11-30");
    expect(grid).toContain("2026-12-31");
    expect(addMonths("2026-12-18", 1)).toBe("2027-01-01");
  });

  it.each([
    ["17:00", "22:00", 300],
    ["22:00", "06:00", 480], // ends the next day
    ["09:00", "09:00", 1440], // same time = 24h
    ["23:59", "00:00", 1],
  ])("spanMinutes(%s, %s) = %i", (a, b, want) => expect(spanMinutes(a, b)).toBe(want));

  it("adds minutes to a clock time, wrapping at midnight", () => {
    expect(addMinutesToTime("17:00", 30)).toBe("17:30");
    expect(addMinutesToTime("22:30", 120)).toBe("00:30");
  });

  it.each([
    ["09:30", true],
    ["23:59", true],
    ["24:00", false],
    ["9:30", false],
    ["", false],
  ])("isValidTime(%s) = %s", (t, want) => expect(isValidTime(t)).toBe(want));

  it("gives today in the user's time zone, not the browser's", () => {
    const instant = new Date("2026-12-18T16:30:00Z"); // 01:30 on the 19th in Tokyo
    expect(todayIn("Asia/Tokyo", instant)).toBe("2026-12-19");
    expect(todayIn("Europe/London", instant)).toBe("2026-12-18");
  });
});
