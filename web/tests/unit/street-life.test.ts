import { describe, expect, it } from "vitest";

import {
  type Happening,
  happeningMs,
  LONGEST_PAUSE_MS,
  pauseFor,
  SHORTEST_PAUSE_MS,
  StreetLife,
} from "@/components/home/street-life";
import { seeded } from "@/lib/pixel/px";

const ALL: Happening[] = ["ball", "birds", "cat", "neighbour", "stroll"];

describe("the street at rest", () => {
  it("rests between the shortest and the longest pause", () => {
    expect(pauseFor(0)).toBe(SHORTEST_PAUSE_MS);
    expect(pauseFor(1)).toBe(LONGEST_PAUSE_MS);
  });

  it("begins exactly when the pause is over, and ends exactly on time", () => {
    const life = new StreetLife(() => 0);
    expect(life.update(0, ["ball"])).toBeNull();
    expect(life.update(SHORTEST_PAUSE_MS - 1, ["ball"])).toBeNull();
    expect(life.update(SHORTEST_PAUSE_MS, ["ball"])).toBe("ball");
    expect(life.progress("ball", SHORTEST_PAUSE_MS)).toBe(0);
    const end = SHORTEST_PAUSE_MS + happeningMs("ball", 0);
    life.update(end - 1, ["ball"]);
    expect(life.progress("ball", end - 1)).toBeLessThan(1);
    life.update(end, ["ball"]);
    expect(life.progress("ball", end)).toBeNull();
  });

  it("shows one thing at a time, never the same twice, after uneven pauses", () => {
    const life = new StreetLife(seeded(3));
    life.width = 200;
    const begun: { what: Happening; at: number }[] = [];
    for (let time = 0; time < 600_000; time += 100) {
      const what = life.update(time, ALL);
      if (what) begun.push({ what, at: time });
      expect(ALL.filter((w) => life.progress(w, time) !== null).length).toBeLessThanOrEqual(1);
    }
    expect(new Set(begun.map((b) => b.what)).size).toBe(ALL.length);
    const pauses = begun.slice(1).map(({ what, at }, i) => {
      const before = begun[i]!;
      expect(what).not.toBe(before.what);
      return at - before.at - happeningMs(before.what, 200);
    });
    expect(Math.min(...pauses)).toBeGreaterThanOrEqual(SHORTEST_PAUSE_MS - 100);
    expect(Math.max(...pauses)).toBeLessThanOrEqual(LONGEST_PAUSE_MS + 200);
    expect(new Set(pauses.map((p) => Math.round(p / 500))).size).toBeGreaterThan(5);
  });

  it("lets a neighbour walk on, but not a hopping rice ball, when something real happens", () => {
    for (const [what, goesOn] of [
      ["neighbour", true],
      ["ball", false],
      ["stroll", false],
    ] as const) {
      const life = new StreetLife(() => 0);
      life.width = 200;
      life.update(0, [what]);
      life.update(SHORTEST_PAUSE_MS, [what]);
      life.hush();
      expect(life.progress(what, SHORTEST_PAUSE_MS + 100) !== null).toBe(goesOn);
    }
  });

  it("does nothing when nothing is possible", () => {
    const life = new StreetLife(() => 0);
    life.update(0, []);
    expect(life.update(60_000, [])).toBeNull();
  });
});
