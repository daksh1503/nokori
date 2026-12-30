import { describe, expect, it, vi } from "vitest";

import { monthOnWall, monthPage, monthsOf } from "@/components/settings/month-page";
import { roomFacts, type Tried } from "@/components/settings/room-facts";
import { handsAt, onTheRail, turnClock } from "@/components/settings/room-scene";
import { holesIn } from "@/components/settings/spotlight";
import { THINGS, extentOf, sideOf, type Thing } from "@/components/settings/things";
import { placeFor } from "@/components/settings/use-room-in-view";
import type { Job, LimitSettings, VacationPeriod } from "@/lib/api";

vi.mock("@/i18n/navigation", () => ({}));

const today = "2026-12-28";
const spring = { id: "spring", startDate: "2027-01-18", endDate: "2027-02-16" } as VacationPeriod;
const job = (id: string, archived = false) =>
  ({ id, name: `${id} shop`, color: "#0F766E", archived }) as Job;
const saved = {
  jobs: [job("a"), job("b"), job("old", true)],
  vacations: [spring],
  limits: { mode: "safe", safetyBufferMinutes: 90 } as LimitSettings,
  hasPermit: true,
  today,
};
const marked = (tried: Tried | null) => {
  const { month, page } = roomFacts(saved, tried);
  const days = page.marked.flatMap((is, n) => (is ? [n + 1] : []));
  return [month, days[0], days.at(-1)];
};

describe("the wall calendar", () => {
  it("begins its weeks on Monday and has every day of the month", () => {
    expect(monthPage("2027-02-10", []).lead).toBe(0); // 1 February 2027 is a Monday
    expect(monthPage("2027-01-31", []).lead).toBe(4); // a Friday
    expect(monthPage("2028-02-10", []).marked).toHaveLength(29);
    expect(monthPage("2026-12-28", []).marked).toHaveLength(31);
  });

  it.each([
    ["the next vacation", today, [spring], "2027-01-01"],
    ["today, on the first day of one", "2027-01-18", [spring], "2027-01-01"],
    ["today, while one runs", "2027-02-16", [spring], "2027-02-01"],
    ["today, when it is over", "2027-02-17", [spring], "2027-02-01"],
    ["today, when there is none", today, [], "2026-12-01"],
  ])("shows the month of %s", (_, day, vacations, month) => {
    expect(monthOnWall(day, vacations)).toBe(month);
  });

  it("needs one sheet for every month a vacation touches", () => {
    expect(monthsOf(spring)).toEqual(["2027-01-01", "2027-02-01"]);
    expect(monthsOf({ startDate: "2026-12-31", endDate: "2027-01-01" })).toEqual([
      "2026-12-01",
      "2027-01-01",
    ]);
  });

  it.each<[string, Tried | null, unknown[]]>([
    ["what is saved", null, ["2027-01-01", 18, 31]],
    [
      "typed dates",
      { vacation: { id: null, startDate: "2027-03-08", endDate: "2027-03-20" } },
      ["2027-03-01", 8, 20],
    ],
    [
      "one day while the other is not typed",
      { vacation: { id: null, startDate: "2027-03-08", endDate: "" } },
      ["2027-03-01", 8, 8],
    ],
    [
      "nothing for a last day before the first",
      { vacation: { id: null, startDate: "2027-03-08", endDate: "2027-03-01" } },
      ["2027-03-01", undefined, undefined],
    ],
    [
      "the new dates of a vacation in place of the old",
      { vacation: { id: "spring", startDate: "2027-01-25", endDate: "2027-01-26" } },
      ["2027-01-01", 25, 26],
    ],
  ])("marks %s", (_, tried, expected) => {
    expect(marked(tried)).toEqual(expected);
  });
});

describe("what is tried in a box", () => {
  it("shows on the jar and the book; the saved settings stay as they are", () => {
    expect(roomFacts(saved, null)).toMatchObject({ bufferMinutes: 90, book: "plain" });
    expect(roomFacts(saved, { bufferMinutes: 240 }).bufferMinutes).toBe(240);
    expect(roomFacts(saved, { mode: "standard" }).book).toBe("risky");
    expect(saved.limits.safetyBufferMinutes).toBe(90);
  });

  it("shows on the uniform: another colour, a new job, an archived one in the hand", () => {
    const rail = (tried: Tried | null) =>
      roomFacts(saved, tried).jobs.map((j) => `${j.letter} ${j.color} ${j.held}`);
    const of = (id: string | null) => ({ job: { id, name: "new", color: "#112233" } });
    expect(rail(null)).toEqual(["A #0F766E false", "B #0F766E false"]);
    expect(rail(of("a"))).toEqual(["N #112233 true", "B #0F766E false"]);
    expect(rail(of(null))).toHaveLength(3);
    expect(rail(of("old"))).toHaveLength(3);
  });

  it("keeps the job in the hand on the rail when there are more than fit", () => {
    const jobs = Array.from({ length: 6 }, (_, n) => ({ n, held: n === 5 }));
    const hung = onTheRail(jobs);
    expect(hung.length).toBeLessThan(6);
    expect(hung.at(-1)?.n).toBe(5);
    expect(onTheRail(jobs.slice(0, 2))).toEqual(jobs.slice(0, 2));
  });
});

describe("what could not be loaded", () => {
  it("is not drawn as if it were known", () => {
    const facts = roomFacts(
      { ...saved, jobs: undefined, vacations: undefined, limits: undefined },
      null,
    );
    expect(facts).toMatchObject({ bufferMinutes: null, book: "blank", jobs: [] });
    expect(facts.page.marked).toEqual([]);
  });
});

describe("the clock", () => {
  it.each([
    ["forward", 600, 660, 630],
    ["back", 660, 600, 630],
    ["over midnight", 1420, 20, 0],
    ["back over midnight", 20, 1420, 0],
  ])("turns %s the short way", (_, from, to, half) => {
    const clock = { from, to, at: 0 };
    expect([handsAt(clock, 0), handsAt(clock, 0.5), handsAt(clock, 1)]).toEqual([from, half, to]);
  });

  it("stands right at once in the first picture, and turns on from where it is", () => {
    expect(handsAt(turnClock(null, 1360, 5), 0)).toBe(1360);
    const turning = { from: 600, to: 660, at: 0 };
    expect(turnClock(turning, 660, 100)).toBe(turning);
    expect(turnClock(turning, 600, 450)).toEqual({ from: 630, to: 600, at: 450 });
  });
});

describe("the light on a thing", () => {
  const things = Object.keys(THINGS) as Thing[];

  it("has one hole for each lit place", () => {
    const rings = (lit: Parameters<typeof holesIn>[0]) => holesIn(lit).split("0% 0%").length;
    const rect = { x: 0, y: 0, w: 10, h: 10 };
    expect(rings([rect, rect]) - rings([rect])).toBe(1);
  });

  it("opens the box of each thing on the side where the thing is", () => {
    expect(things.filter((thing) => sideOf(thing) === "left").sort()).toEqual([
      "buffer",
      "light",
      "limits",
      "timezone",
    ]);
  });

  it("counts the signs of a thing to its height, also those below its light", () => {
    expect(extentOf("name")).toEqual({ top: 181, bottom: 230 });
    expect(extentOf("light")).toEqual({ top: 0, bottom: 108 });
  });

  it.each([
    ["it is seen already", { top: 100, bottom: 200, free: 300, now: 0 }, 0],
    ["the box would cover it", { top: 400, bottom: 500, free: 300, now: 0 }, 200],
    ["it is above the window", { top: 100, bottom: 200, free: 300, now: 400 }, 100],
    [
      "it is taller than the free part: its foot counts",
      { top: 0, bottom: 500, free: 300, now: 0 },
      200,
    ],
  ])("the page moves no more than it must when %s", (_, place, goal) => {
    expect(placeFor(place)).toBe(goal);
  });
});
