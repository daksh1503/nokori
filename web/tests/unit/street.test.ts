import { describe, expect, it } from "vitest";

import { abovePic, aboveOf } from "@/components/frame/demo-scene";
import { BIG_GLYPHS } from "@/lib/pixel/glyphs";
import { colourNumber, jobRamp, type Pic } from "@/lib/pixel/px";
import { blockPic, squarePic } from "@/lib/pixel/street";
import { LYING_FUTON, lyingFuton } from "@/lib/pixel/things";
import { farTownPic } from "@/lib/pixel/town";

const count = (pic: Pic, name: string) => pic.i.filter((n) => n === colourNumber(name)).length;
const inks = (names: string[]) => new Set(names.map(colourNumber));

const streets: [string, (state: Parameters<typeof blockPic>[0]) => Pic][] = [
  ["phone", (state) => squarePic(130, state)],
  ["wide", blockPic],
];

describe.each(streets)("the street on a %s screen", (_, draw) => {
  const bare = { slips: [] };

  it("says open only when it is told so", () => {
    const [open, closed] = [draw({ ...bare, isOpen: true }), draw(bare)];
    expect(count(open, "redl")).toBeGreaterThan(count(closed, "redl"));
    expect(count(closed, "sgn0")).toBeLessThan(count(open, "sgn0"));
    // the lamp is out: less light on the street
    const light = (pic: Pic) => pic.lamp.reduce((sum, v) => sum + v, 0);
    expect(light(closed)).toBeLessThan(light(open));
    expect(draw({ ...bare, isOpen: false }).i).toEqual(closed.i);
  });

  it("pins one slip for each shift, in the colour of its job", () => {
    const [red, blue] = ["#c2410c", "#1d4ed8"];
    const edge = (slips: string[], color: string) =>
      count(draw({ slips }), jobRamp(color) + 1) - count(draw(bare), jobRamp(color) + 1);
    const one = edge([red], red);
    expect(one).toBeGreaterThan(0);
    expect(edge([red, blue], red)).toBe(one);
    expect(edge([red, blue], blue)).toBeGreaterThan(0);
    const four = [red, red, red, red];
    expect(draw({ slips: [...four, blue] }).i).toEqual(draw({ slips: four }).i);
  });

  it("has no pink on the map unless days are over the limit", () => {
    expect(count(draw(bare), "fut1") + count(draw(bare), "fut2")).toBe(0);
    expect(count(draw({ ...bare, isOver: true }), "fut1")).toBeGreaterThan(20);
  });
});

it("lets the wires of the wide street go on into the next block", () => {
  const block = blockPic({ slips: [] });
  const ink = colourNumber("ink1");
  const wiresAt = (x: number) =>
    Array.from({ length: 50 }, (_, y) => y).filter((y) => block.i[y * block.w + x] === ink);
  const [last, first] = [wiresAt(block.w - 1), wiresAt(0)];
  expect(first).toHaveLength(2);
  expect(last).toHaveLength(2);
  first.forEach((y, k) => expect(Math.abs(y - last[k]!)).toBeLessThanOrEqual(1));
});

describe("the far town", () => {
  it("goes on without a cliff where one picture ends and the next begins", () => {
    const far = farTownPic();
    const hill = inks(["hill0", "hill1", "hill2"]);
    const isHill = (x: number, y: number) => hill.has(far.i[y * far.w + x]!);
    const topAt = (x: number) => {
      // single dots above the hill are haze
      for (let y = 0; y < far.h - 2; y++)
        if (isHill(x, y) && isHill(x, y + 1) && isHill(x, y + 2)) return y;
      return far.h;
    };
    const steps = Array.from({ length: far.w }, (_, x) =>
      Math.abs(topAt((x + 1) % far.w) - topAt(x)),
    );
    expect(steps.at(-1)).toBeLessThanOrEqual(2);
    expect(Math.max(...steps)).toBeLessThanOrEqual(3);
  });

  it("cuts no house at the edge", () => {
    const far = farTownPic();
    // above the ground, the last column is a gap between two houses
    const wall = inks(["far1", "far2"]);
    const column = Array.from({ length: far.h }, (_, y) => far.i[y * far.w + far.w - 1]!);
    expect(column.filter((ink) => wall.has(ink)).length).toBeLessThanOrEqual(6);
  });
});

describe("the letters of the sign", () => {
  it.each(["準", "備"])("%s stands on the grid of the others", (letter) => {
    const rows = BIG_GLYPHS[letter]!;
    expect(rows).toHaveLength(16);
    for (const row of rows) expect(row).toMatch(/^[.#]{16}$/);
  });
});

describe("the futon in the street", () => {
  it("breathes", () => {
    expect(lyingFuton(LYING_FUTON.width, 1).i).not.toEqual(lyingFuton(LYING_FUTON.width).i);
  });

  it.each([40, 32, 24, 18])("fills its place from edge to edge when it is %i wide", (width) => {
    const { w, h, i } = lyingFuton(width);
    const drawn = [...i].flatMap((n, at) => (n ? [[at % w, Math.floor(at / w)] as const] : []));
    const [xs, ys] = [drawn.map(([x]) => x), drawn.map(([, y]) => y)];
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, width - 1]);
    expect(Math.min(...ys)).toBeLessThanOrEqual(1);
    expect([Math.max(...ys), h]).toEqual([LYING_FUTON.height - 1, 17]);
  });
});

describe("the sign of the demo", () => {
  const sign = { x: 30, y: 3, width: 60 };
  it.each([
    ["/home", "sky", "sky0"],
    ["/settings", "ceiling", "wood2"],
  ] as const)("on %s it hangs from the %s", (path, above, ink) => {
    expect(aboveOf(path)).toBe(above);
    const pic = abovePic(130, 15, above, sign);
    expect(count(pic, ink)).toBeGreaterThan(130 * 15 * 0.85);
    expect(count(pic, "wood1")).toBe(8);
  });

  it("lets the sky of the page itself be seen over the calendar", () => {
    expect(aboveOf("/calendar")).toBe("page");
    const pic = abovePic(130, 15, "page", sign);
    expect(pic.i.filter(Boolean)).toHaveLength(16);
  });
});
