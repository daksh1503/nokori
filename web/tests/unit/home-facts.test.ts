import { describe, expect, it } from "vitest";

import {
  busiestMeter,
  isLateToday,
  mainAction,
  needsUniversity,
  standardCaps,
  streetColors,
  troublesOf,
} from "@/components/home/home-facts";
import {
  boxFill,
  boxPlaces,
  EMPTY_BOX,
  energyFor,
  halvesBetween,
  stepTowards,
} from "@/components/home/lunch-box";
import type { DashboardStatus, Meter, OverStretch, Shift, Window } from "@/lib/api";

const meter = (over: Partial<Meter> = {}): Meter => ({
  rule: "class_window_cap",
  capMinutes: 1680,
  usedMinutes: 1470,
  remainingMinutes: 210,
  bufferLeftMinutes: 120,
  status: "ok",
  ...over,
});

const shift = (over: Partial<Shift>): Shift => ({
  id: "s",
  jobId: "j",
  branchId: null,
  date: "2027-01-05",
  start: "17:00",
  end: "22:00",
  endsNextDay: false,
  breakMinutes: 0,
  workedMinutes: 300,
  startAt: "2027-01-05T08:00:00Z",
  endAt: "2027-01-05T13:00:00Z",
  source: "manual",
  note: "",
  createdAt: "",
  updatedAt: "",
  ...over,
});

describe("the lunch box", () => {
  it.each([
    [1680, 90, { rice: 27, wrapped: 2 }],
    [2400, 90, { rice: 39, wrapped: 2 }],
    [480, 90, { rice: 7, wrapped: 2 }],
    [1680, 30, { rice: 28, wrapped: 1 }],
    [480, 480, { rice: 1, wrapped: 8 }],
  ])("has places for a limit of %i minutes with a buffer of %i", (capMinutes, buffer, places) => {
    expect(boxPlaces({ capMinutes }, buffer)).toEqual(places);
  });

  it.each([
    // time left, buffer whole
    [810, 900, { rice: 13, half: true, crumbs: false, wrapped: 1, wrappedHalf: true }],
    [10, 100, { rice: 0, half: false, crumbs: true, wrapped: 1, wrappedHalf: true }],
    // exactly at the buffer, one minute into it, exactly at the limit, one minute over
    [0, 90, { rice: 0, half: false, crumbs: false, wrapped: 1, wrappedHalf: true }],
    [-1, 89, { rice: 0, half: false, crumbs: false, wrapped: 1, wrappedHalf: false }],
    [-90, 0, { rice: 0, half: false, crumbs: false, wrapped: 0, wrappedHalf: false }],
    [-91, -1, { rice: 0, half: false, crumbs: false, wrapped: 0, wrappedHalf: false }],
  ])("shows %i minutes with the buffer kept, %i in all", (left, remaining, fill) => {
    expect(boxFill({ bufferLeftMinutes: left, remainingMinutes: remaining }, 90)).toEqual(fill);
  });

  // the wrapped rice is what is left of the buffer: 60 minutes a ball, 30 a half
  it.each([
    [90, 90, 1, true],
    [90, 89, 1, false],
    [90, 60, 1, false],
    [90, 59, 0, true],
    [90, 30, 0, true],
    [90, 29, 0, false],
    [30, 30, 0, true],
    [30, 29, 0, false],
    [60, 60, 1, false],
    [120, 120, 2, false],
    [120, 119, 1, true],
    [480, 480, 8, false],
  ])("of a buffer of %i with %i minutes left: %i whole, half: %s", (buffer, left, whole, half) => {
    const spent = { bufferLeftMinutes: left - buffer, remainingMinutes: left };
    expect(boxFill(spent, buffer)).toEqual({
      rice: 0,
      half: false,
      crumbs: false,
      wrapped: whole,
      wrappedHalf: half,
    });
  });

  it("never wraps more than the buffer, and nothing without one", () => {
    const plenty = { bufferLeftMinutes: 600, remainingMinutes: 630 };
    expect(boxFill(plenty, 30)).toMatchObject({ rice: 10, wrapped: 0, wrappedHalf: true });
    const none = { bufferLeftMinutes: 600, remainingMinutes: 600 };
    expect(boxFill(none, 0)).toMatchObject({ rice: 10, wrapped: 0, wrappedHalf: false });
  });

  it("goes from one filling to another by halves: rice first, the buffer last", () => {
    const full = { rice: 1, half: false, wrapped: 1, wrappedHalf: true };
    expect(halvesBetween(full, EMPTY_BOX)).toBe(5);
    const one = stepTowards(full, EMPTY_BOX, 1);
    expect(one).toMatchObject({ rice: 0, half: true, wrapped: 1, wrappedHalf: true });
    expect(stepTowards(one, EMPTY_BOX, 2)).toMatchObject({ rice: 0, half: false, wrapped: 1 });
    expect(stepTowards(EMPTY_BOX, full, 4)).toMatchObject({ half: true, wrapped: 1 });
    expect(stepTowards(EMPTY_BOX, full, 9)).toBe(full);
  });

  it("shows the student's own energy", () => {
    expect(energyFor(meter({ bufferLeftMinutes: 240 }), true)).toBe("brisk");
    expect(energyFor(meter({ bufferLeftMinutes: 239 }), true)).toBe("tired");
    expect(energyFor(meter({ bufferLeftMinutes: 0 }), true)).toBe("spent");
    expect(energyFor(meter({ remainingMinutes: -1, bufferLeftMinutes: -91 }), true)).toBe("asleep");
    expect(energyFor(meter(), false)).toBe("spent");
  });
});

describe("what is wrong", () => {
  const over: OverStretch = {
    from: "2027-01-04",
    to: "2027-01-10",
    worst: meter({ remainingMinutes: -60 }),
    worstFrom: "2027-01-04",
    worstTo: "2027-01-10",
  };
  const now = new Date("2027-01-05T07:59:00Z");
  const canFix = (shifts: Shift[], at = now) => troublesOf([over], shifts, at)[0]!.canFix;

  it("can be put right only with a shift that has not started", () => {
    expect(canFix([shift({})])).toBe(true);
    expect(canFix([shift({})], new Date("2027-01-05T08:00:00Z"))).toBe(false);
    expect(canFix([])).toBe(false);
    expect(canFix([shift({ date: "2027-01-11", startAt: "2027-01-11T08:00:00Z" })])).toBe(false);
  });

  it("comes in the order of the dates, a single day before the 7 days from it", () => {
    const at = (worstFrom: string, worstTo: string) => ({ ...over, worstFrom, worstTo });
    const later = at("2027-02-19", "2027-02-25");
    const week = at("2027-02-07", "2027-02-13");
    const day = at("2027-02-07", "2027-02-07");
    const order = troublesOf([later, week, day], [], now).map((x) => x.stretch);
    expect(order).toEqual([day, week, later]);
  });

  it("counts a night shift that ends inside the stretch", () => {
    const night = { date: "2027-01-03", start: "22:00", endsNextDay: true };
    const before = new Date("2027-01-02T00:00:00Z");
    const startAt = "2027-01-03T13:00:00Z";
    expect(canFix([shift({ ...night, end: "03:00", startAt })], before)).toBe(true);
    expect(canFix([shift({ ...night, end: "00:00", startAt })], before)).toBe(false);
  });
});

describe("Standard mode", () => {
  const caps = [
    meter({ rule: "standard_class_day_cap" }),
    meter({ rule: "standard_total_cap", capMinutes: 2400 }),
  ];
  const week = (kind: "class" | "vacation", c = caps) =>
    ({ caps: c, days: [{ date: "2027-01-04", kind, minutes: 0 }] }) as unknown as Window;

  it("names both limits only when a vacation day is in the 7 days", () => {
    expect(standardCaps(week("vacation"))?.total.capMinutes).toBe(2400);
    expect(standardCaps(week("class"))).toBeNull();
    expect(standardCaps(week("vacation", [meter()]))).toBeNull();
  });
});

describe("the colours of the street", () => {
  const jobs = [
    { id: "a", name: "FamilyMart", color: "#111111", archived: false },
    { id: "b", name: "Old ramen shop", color: "#222222", archived: true },
    { id: "c", name: "Tutoring", color: "#333333", archived: false },
  ];
  const now = new Date("2027-01-05T00:00:00Z");
  const on = (day: number, jobId: string) =>
    shift({
      jobId,
      date: `2027-01-0${day}`,
      startAt: `2027-01-0${day}T08:00:00Z`,
      endAt: `2027-01-0${day}T13:00:00Z`,
    });

  it("give the shops the colours of the jobs the student has now", () => {
    expect(streetColors(jobs, [], now)).toMatchObject({ konbini: "#111111", noodles: undefined });
  });

  it("pin one slip for each coming shift, in the order of the days", () => {
    const shifts = [on(4, "c"), on(6, "a"), on(7, "c"), on(8, "b")];
    // the shift of the 4th is over; an archived job keeps its colour
    expect(streetColors(jobs, shifts, now).slips).toEqual(["#111111", "#333333", "#222222"]);
  });

  it("pin four at most, and none while no shift is known", () => {
    const five = [5, 6, 7, 8, 9].map((day) => on(day, "a"));
    expect(streetColors(jobs, five, now).slips).toHaveLength(4);
    expect(streetColors(jobs, five.slice(0, 1), now).slips).toHaveLength(1);
    expect(streetColors(jobs, [], now).slips).toEqual([]);
    expect(streetColors(jobs, null, now).slips).toEqual([]);
  });
});

describe("words that go with the answer", () => {
  it.each([
    ["2026-12-28T08:59:00Z", "Asia/Tokyo", false],
    ["2026-12-28T09:00:00Z", "Asia/Tokyo", true],
    ["2026-12-28T14:59:00Z", "Asia/Tokyo", true],
    ["2026-12-28T15:00:00Z", "Asia/Tokyo", false],
    ["2026-12-28T09:00:00Z", "Europe/London", false],
  ])("late today at %s in %s: %s", (at, zone, isLate) => {
    expect(isLateToday(new Date(at), zone)).toBe(isLate);
  });

  const standard = (over: {
    mode?: string;
    rule?: Meter["rule"];
    start?: string;
    isCrossover?: boolean;
    /** The first vacation day after the 28th. */
    vacationFrom?: string;
  }) =>
    needsUniversity({
      mode: over.mode ?? "standard",
      today: {
        windowStart: "2026-12-25",
        windowEnd: "2026-12-31",
        binding: meter({ rule: over.rule ?? "standard_total_cap" }),
      },
      currentWindow: {
        start: over.start ?? "2026-12-25",
        isCrossover: over.isCrossover ?? true,
        days: ["2026-12-25", "2026-12-28"].map((date) => ({ date, kind: "class", minutes: 0 })),
      },
      outlook: ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"].map((date) => ({
        date,
        kind: over.vacationFrom && date >= over.vacationFrom ? "vacation" : "class",
      })),
    } as unknown as DashboardStatus);
  it("ask for the university only when class and vacation days are mixed", () => {
    expect(standard({})).toBe(true);
    const later = { start: "2026-12-22", isCrossover: false };
    expect(standard({ ...later, vacationFrom: "2026-12-31" })).toBe(true);
    expect(standard({ ...later, vacationFrom: "2027-01-01" })).toBe(false);
    expect(standard({ isCrossover: false })).toBe(false);
    expect(standard({ mode: "safe" })).toBe(false);
    expect(standard({ rule: "standard_class_day_cap" })).toBe(true);
    expect(standard({ rule: "vacation_daily_cap" })).toBe(false);
  });
});

it("puts a week right before it asks for a job", () => {
  const home = { isKnown: true, hasPermit: true, hasJobs: false, canFix: true, hasNextShift: true };
  expect(mainAction(home)).toBe("fix");
  expect(mainAction({ ...home, canFix: false })).toBe("job");
});

describe("busiestMeter", () => {
  const week = (binding: Meter, totalMinutes = binding.usedMinutes) =>
    busiestMeter({ binding, totalMinutes } as Window);
  it("gives the limit that decides the 7 days", () => {
    const full = meter({ usedMinutes: 1680, remainingMinutes: 0 });
    expect(week(full)).toBe(full);
    const classDays = meter({ rule: "standard_class_day_cap" });
    expect(week(classDays, 2100)).toBe(classDays);
  });
  it("gives none for one vacation day, or without a shift", () => {
    expect(week(meter({ rule: "vacation_daily_cap", capMinutes: 480 }))).toBeNull();
    expect(week(meter({ usedMinutes: 0 }))).toBeNull();
  });
});
