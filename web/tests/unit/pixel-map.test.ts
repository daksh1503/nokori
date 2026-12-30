import { describe, expect, it } from "vitest";

import { addDays } from "@/lib/dates";
import { TownMap, kerbPic, placeShops, walkerHome, walkerStep } from "@/lib/pixel/map";
import type { TownDay, TownMapData, TownShop } from "@/lib/pixel/model";
import { type Pic, colourNumber } from "@/lib/pixel/px";
import { Road, roadPlanFor } from "@/lib/pixel/road";

const FIRST = "2026-12-21"; // a Monday
const TODAY = "2026-12-28";
const phone = { unit: 2, width: 195 };
const road = new Road(roadPlanFor(phone, FIRST, 28));

const shop = (id: string, more: Partial<TownShop> = {}): TownShop => ({
  id,
  color: "#0F766E",
  letter: "K",
  done: false,
  ...more,
});

/** Four weeks; the first one is over, and `full` has no time left. */
function town(
  more: Partial<TownMapData> = {},
  shops: Record<string, TownShop[]> = {},
  [fullFrom, fullTo] = ["", ""],
): TownMap {
  const days = Array.from({ length: 28 }, (_, i): TownDay => {
    const date = addDays(FIRST, i);
    const past = date < TODAY;
    return {
      date,
      past,
      today: date === TODAY,
      room: !past && !(fullFrom <= date && date <= fullTo),
      vacation: false,
      shops: shops[date] ?? [],
    };
  });
  return new TownMap({ days, over: [], frame: null, ...more }, road);
}

/** Dots of these colours on one height of a picture, between two places. */
function countAt(pic: Pic, y: number, names: string[], from = 0, to = pic.w): number {
  const wanted = names.map(colourNumber);
  return pic.i.slice(y * pic.w + from, y * pic.w + to).filter((n) => wanted.includes(n)).length;
}

const KERB = ["curbO0", "kerbWhite"];

describe("the road", () => {
  it("has seven plots to a row", () => {
    expect(road.rows).toBe(4);
    expect(road.plots.map((p) => p.r)).toEqual(road.plots.map((_, i) => Math.floor(i / 7)));
    expect(road.plot("2026-12-28")).toMatchObject({ i: 7, r: 1, x: road.plots[0].x });
    expect(road.plot("2026-12-20")).toBeUndefined();
    expect(road.plot("2027-01-18")).toBeUndefined();
  });

  it("keeps a Monday to Sunday window on its own row", () => {
    expect(road.rowsOf(road.range("2027-01-04", "2027-01-10")!)).toEqual([2]);
  });

  it("runs over two rows when the window does", () => {
    const stretch = road.range("2026-12-31", "2027-01-06")!;
    expect(road.rowsOf(stretch)).toEqual([1, 2]);
    const rows = new Set<number>();
    road.each(stretch, (_x, y, _s, d) => rows.add(y - d));
    expect([...rows]).toEqual([road.roadY(1), road.roadY(2)]);
  });

  it("cuts a range that starts before the first day or ends after the last", () => {
    expect(road.range("2026-12-01", "2026-12-22")![0]).toBe(0);
    expect(road.range("2027-01-16", "2027-02-01")![1]).toBe(road.length);
    expect(road.range("2026-12-01", "2026-12-20")).toBeNull();
    expect(road.range("2027-01-18", "2027-01-20")).toBeNull();
  });

  it("finds the place of a plot again", () => {
    for (const plot of road.plots) {
      expect(road.at(plot.s).x).toBeCloseTo(plot.x);
      expect(road.at(plot.s).r).toBe(plot.r);
    }
  });

  it("makes room for a second line of times in one row", () => {
    const taller = new Road(roadPlanFor(phone, FIRST, 28, [0, 7]));
    expect(taller.roadY(0)).toBe(road.roadY(0));
    expect(taller.roadY(1)).toBe(road.roadY(1) + 7);
    expect(taller.rowTop(2)).toBe(road.rowTop(2) + 7);
    expect(taller.height).toBe(road.height + 7);
  });
});

describe("shops on a plot", () => {
  const widths = [185, 195, 214, 256, 384, 400, 427, 480, 720];

  it.each(widths)("two on one day stay on their own plot, %i dots wide", (width) => {
    const r = new Road(roadPlanFor({ unit: 2, width }, FIRST, 14));
    for (const plot of r.plots) {
      const [a, b] = placeShops(r, plot, [shop("a"), shop("b")]);
      expect(a.x).toBeGreaterThanOrEqual(plot.x - r.cell / 2);
      expect(b.x + b.width).toBeLessThanOrEqual(plot.x + r.cell / 2);
      expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1);
    }
  });

  it("three on one day do as well", () => {
    for (const plot of road.plots) {
      const places = placeShops(road, plot, [shop("a"), shop("b"), shop("c")]);
      expect(places).toHaveLength(3);
      expect(places[0].x).toBeGreaterThanOrEqual(plot.x - road.cell / 2);
      expect(places[2].x + places[2].width).toBeLessThanOrEqual(plot.x + road.cell / 2);
    }
  });

  it("puts a shop on the half it is told", () => {
    const [second] = placeShops(road, road.plots[3], [shop("a", { half: "second" })]);
    const [first] = placeShops(road, road.plots[3], [shop("a", { half: "first" })]);
    expect(second.x).toBeGreaterThan(first.x);
  });

  it("changes no dot of the neighbours' plots", () => {
    const pair = { "2026-12-31": [shop("a"), shop("b", { color: "#C2410C", letter: "R" })] };
    const before = town().things({ time: 0, moving: false });
    const added = town({}, pair)
      .things({ time: 0, moving: false })
      .filter((t) => !before.some((b) => b.pic === t.pic && b.x === t.x && b.y === t.y));
    const plot = road.plot("2026-12-31")!;
    expect(added).toHaveLength(2);
    for (const t of added) {
      expect(t.x).toBeGreaterThanOrEqual(plot.x - road.cell / 2);
      expect(t.x + t.pic.w).toBeLessThanOrEqual(plot.x + road.cell / 2);
    }
  });
});

describe("the frame of 7 days", () => {
  const over = [{ from: "2027-01-04", to: "2027-01-10" }];
  const frame = { from: "2026-12-31", to: "2027-01-06" };
  const finished = town({ over, frame }).finished();
  const edges = (r: number) => [road.roadY(r) - 7, road.roadY(r) + 7];

  it("lies over the sleeping futon, along both edges of the road", () => {
    const end = Math.floor(
      road.range(frame.from, frame.to)![1] - road.range("2027-01-04", "2027-01-04")![0],
    );
    for (const y of edges(2)) expect(countAt(finished, y, KERB, 12, end)).toBe(end - 12);
    // the futon is still there, in the middle and after the frame
    expect(countAt(finished, road.roadY(2) + 2, ["fut0", "fut1", "fut2", "fut3"])).toBeGreaterThan(
      80,
    );
    expect(countAt(finished, road.roadY(2) - 7, KERB, end + 9)).toBe(0);
  });

  it("is on every row it touches and on no other", () => {
    for (const y of edges(1)) expect(countAt(finished, y, KERB)).toBeGreaterThan(80);
    for (const y of [...edges(0), ...edges(3)]) expect(countAt(finished, y, KERB)).toBe(0);
  });

  it("is not drawn for days that are not on the map", () => {
    expect(kerbPic(road, { from: "2028-01-01", to: "2028-01-07" })).toBeNull();
  });

  it("can move without painting the town again", () => {
    const plain = town({ over });
    expect(plain.withFrame(frame).ground).toBe(plain.ground);
    expect(plain.withFrame(frame).finished().i).toEqual(finished.i);
  });
});

describe("the town map", () => {
  it("has snow where nothing is free, grass where there is time, bare earth when over", () => {
    const { ground } = town({}, {}, ["2027-01-04", "2027-01-10"]);
    const floor = (r: number) => road.rowTop(r) + road.floor + 3;
    expect(countAt(ground, floor(0), ["pla1", "pla2", "pla3"])).toBeGreaterThan(150);
    expect(countAt(ground, floor(1), ["grn0", "grn1", "grn2"])).toBeGreaterThan(150);
    expect(countAt(ground, floor(2), ["cloth0", "cloth1", "cloth2"])).toBeGreaterThan(150);
  });

  it("puts a sign on coming days without a shift only", () => {
    const things = town({}, { [TODAY]: [shop("a")] }).things({ time: 0, moving: false });
    // 28 days, 7 of them past, one with a shop; the tunnels are 25 high
    expect(things.filter((t) => t.pic.h === 9)).toHaveLength(20);
  });

  it("does not move when nothing may move", () => {
    const map = town(
      { over: [{ from: TODAY, to: TODAY }] },
      { "2026-12-30": [shop("a", { letter: "R" })] },
    );
    const at = (time: number, moving: boolean) => map.things({ time, moving });
    expect(at(1700, false)).toEqual(at(0, false));
    expect(at(200, true).length).toBeGreaterThan(at(0, false).length);
  });

  it("gives only what is near the part that can be seen", () => {
    const map = town();
    const all = map.things({ time: 0, moving: false });
    const some = map.things({ time: 0, moving: false, top: 0, bottom: road.rowTop(1) - 5 });
    expect(some.length).toBeLessThan(all.length / 2);
  });

  it("walks the small student home in steps", () => {
    const goal = walkerHome(road, road.plots[8]);
    let at = walkerHome(road, road.plots[7]);
    let steps = 0;
    for (let next = walkerStep(at, goal); next.walking; next = walkerStep(at, goal)) {
      at = next.at;
      steps++;
    }
    expect(Math.abs(at - goal)).toBeLessThanOrEqual(1);
    expect(steps).toBeLessThan(20);
    expect(walkerStep(0, goal, true)).toEqual({ at: goal, walking: false });
  });

  it("walks as far in one slow picture as in three quick ones", () => {
    let at = 0;
    for (let i = 0; i < 3; i++) at = walkerStep(at, 400).at;
    expect(walkerStep(0, 400, false, 0.1).at).toBeCloseTo(at);
  });
});
