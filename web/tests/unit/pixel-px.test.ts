import { describe, expect, it } from "vitest";

import { Bento, clothPic, lidPic, riceSprites } from "@/lib/pixel/bento";
import * as extra from "@/lib/pixel/extra";
import { drawableLetter } from "@/lib/pixel/glyphs";
import { roadPic, weekStreetPic } from "@/lib/pixel/day-house";
import { bedroomPic } from "@/lib/pixel/day-room";
import { backStreetPic } from "@/lib/pixel/houses";
import { heroSprites, keeperSprites } from "@/lib/pixel/people";
import {
  NEUTRAL_JOB,
  Pic,
  colourNumber,
  css,
  jobInk,
  jobRamp,
  normalizeHex,
  outline,
  seeded,
  spr,
  stack,
  tintedPixels,
} from "@/lib/pixel/px";
import { movingRoomPic, roomPic } from "@/lib/pixel/room";
import { clockPic, counterPic, shopPic, shutterPic, stallPic } from "@/lib/pixel/shop";
import { blockPic, squarePic } from "@/lib/pixel/street";
import { LETTER_SHADES, cutLetters, futonSprites, logoPic } from "@/lib/pixel/things";
import { curtainFrames, farTownPic, skyPic } from "@/lib/pixel/town";

const count = (pic: Pic, name: string) => pic.i.filter((n) => n === colourNumber(name)).length;

/** WCAG contrast of two css("…") colours. */
function contrast(a: string, b: string): number {
  const light = (rgb: string) => {
    const [r, g, bl] = rgb
      .match(/\d+/g)!
      .map((v) => Number(v) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("palette", () => {
  it("gives a day and a night reading of one colour", () => {
    expect(css("ink0")).toBe("rgb(41,33,58)");
    expect(css("sky0", 1)).not.toBe(css("sky0", 0));
  });

  it("refuses a colour that does not exist", () => {
    expect(() => css("nope")).toThrow(/nope/);
    expect(() => new Pic(2, 2).dot(0, 0, "nope")).toThrow(/nope/);
  });
});

describe("job colours", () => {
  it.each([
    ["#0F766E", "#0f766e"],
    ["#0f766e", "#0f766e"],
    ["#aBc", "#aabbcc"],
    ["", NEUTRAL_JOB],
    ["#12", NEUTRAL_JOB],
    ["#12345", NEUTRAL_JOB],
    ["#gggggg", NEUTRAL_JOB],
    ["teal", NEUTRAL_JOB],
    ["#0f766e;", NEUTRAL_JOB],
  ])("reads %j as %s", (given, hex) => {
    expect(normalizeHex(given)).toBe(hex);
    expect(jobRamp(given)).toBe("job" + hex);
  });

  it.each(["#000", "#ffffff", "#808080", "#2a2036", "#00f", "#ff0", "#0F766E", "#C2410C", "??"])(
    "keeps %s apart from the outline, and its letter readable",
    (color) => {
      const ramp = jobRamp(color);
      expect(contrast(css(ramp + 1), css("ink0"))).toBeGreaterThanOrEqual(2);
      expect(contrast(css(ramp + 1), css(jobInk(color)))).toBeGreaterThanOrEqual(1.9);
      for (const shade of [0, 1, 2, 3]) expect(css(ramp + shade)).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
    },
  );
});

describe("Pic", () => {
  it("clips everything to its own size", () => {
    const p = new Pic(4, 3);
    p.rect(-5, -5, 100, 6, "ink0").dot(9, 9, "ink0").dot(-1, 0, "ink0");
    p.line(-3, 2, 8, 2, "red1").put(new Pic(9, 9).rect(0, 0, 9, 9, "ink1"), 3, 1);
    expect(p.i).toHaveLength(12);
    expect(count(p, "ink0")).toBe(4);
    expect(count(p, "red1")).toBe(3);
    expect(count(p, "ink1")).toBe(2);
  });

  it("keeps light inside the picture", () => {
    const p = new Pic(3, 3).shade(-2, -2, 3, 3).pool(0, 0, 50, 50, 9);
    expect([...p.sun]).toEqual([0, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(Math.max(...p.lamp)).toBe(2);
  });

  it.each([
    [0, 0],
    [0.25, 16],
    [0.5, 32],
    [1, 64],
  ])("dithers a share of %d into %i of 64 dots", (share, dots) => {
    expect(count(new Pic(8, 8).dither(0, 0, 8, 8, "ink0", share), "ink0")).toBe(dots);
  });

  it("reads the same dots by day, at night and with the lamps off", () => {
    const p = new Pic(2, 1).rect(0, 0, 2, 1, "win0");
    p.lamp.fill(2);
    const day = p.pixels(0);
    const [lit, unlit] = p.pixels(1, 1);
    expect(day[0]).toBe(day[1]);
    expect(lit).not.toBe(day[0]);
    expect(unlit).not.toBe(lit);
  });

  it("leaves empty dots see-through", () => {
    const sprite = spr("a.\n.a", { a: "ink0" });
    expect([...tintedPixels(sprite, 0, 2)].map(Boolean)).toEqual([true, false, false, true]);
    expect([...tintedPixels(sprite, 0, 2, true)].map(Boolean)).toEqual([false, true, true, false]);
  });
});

describe("sprites", () => {
  it("have the exact size of their text, and two dots more with an outline", () => {
    const s = spr("..a\naaa", { a: "red1" });
    expect([s.w, s.h]).toEqual([3, 2]);
    const o = outline(s, "ink0");
    expect([o.w, o.h]).toEqual([5, 4]);
    expect(count(o, "red1")).toBe(4);
    expect(stack(7, 7, [[o, 1, 1]]).i.filter(Boolean)).toHaveLength(o.i.filter(Boolean).length);
  });

  it("are drawn to size", () => {
    expect([heroSprites().walk[0].w, heroSprites().walk[0].h]).toEqual([20, 33]);
    expect(heroSprites().walk).toHaveLength(6);
    expect([riceSprites().half.w, riceSprites().half.h]).toEqual([13, 12]);
    expect([keeperSprites().stand.w, keeperSprites().stand.h]).toEqual([18, 28]);
  });

  it("are made once", () => {
    expect(heroSprites()).toBe(heroSprites());
  });
});

describe("letters", () => {
  it.each([
    ["Konbini", "K"],
    [" école", "E"],
    ["đêm", "D"],
    ["7-ten", "7"],
    ["居酒屋", "•"],
    ["🍜", "•"],
    ["", "•"],
    ["constructor", "C"],
  ])("draws %j as %s", (name, letter) => {
    expect(drawableLetter(name)).toBe(letter);
  });

  it("cuts big words only from the letters it has", () => {
    expect(cutLetters("Risky", LETTER_SHADES.risky)).toBeInstanceOf(Pic);
    expect(cutLetters("Maybe", LETTER_SHADES.risky)).toBeNull();
    expect(cutLetters("", LETTER_SHADES.no)).toBeNull();
    expect(logoPic().w).toBeGreaterThan(80);
  });
});

describe("lunch box", () => {
  const box = new Bento({ rice: 27, wrapped: 2 }, 127);
  const empty = { rice: 0, half: false, wrapped: 0 };
  const things = (fill: Parameters<Bento["things"]>[0]) => box.things(fill).length;

  it("shows exactly the counts it is given", () => {
    const base = things(empty);
    expect(things({ ...empty, rice: 7 })).toBe(base + 7);
    expect(things({ ...empty, rice: 7, half: true })).toBe(base + 8);
    expect(things({ ...empty, crumbs: true })).toBe(base + 1);
    expect(things({ ...empty, wrapped: 1, wrappedHalf: true })).toBe(base + 2);
  });

  it("never lays more than it has places", () => {
    const full = things({ rice: 27, half: false, wrapped: 2 });
    expect(things({ rice: 99, half: true, wrapped: 9, wrappedHalf: true })).toBe(full);
  });

  it.each([
    [27, 2, 104],
    [39, 2, 127],
    [38, 4, 230],
    [8, 1, 127],
  ])("fits %i and %i in %i dots", (rice, wrapped, available) => {
    expect(new Bento({ rice, wrapped }, available).w).toBeLessThanOrEqual(available + 1);
  });
});

describe("scenes", () => {
  const colors = { slips: ["#0F766E", "#C2410C"], konbini: "#0F766E" };
  const jobs = [{ color: "#0F766E", letter: "居" }];

  it.each<[string, () => Pic, number, number]>([
    ["square", () => squarePic(130, colors), 130, 122],
    ["square, no jobs", () => squarePic(107, { slips: [] }, false), 107, 122],
    ["block", () => blockPic({ slips: [] }), 540, 260],
    ["sky", () => skyPic(130, 90, 60), 130, 90],
    ["far town", farTownPic, 460, 120],
    ["curtain", () => curtainFrames("bad")[3], 76, 24],
    ["stall", () => stallPic(130, 38), 130, 116],
    ["counter", counterPic, 82, 14],
    ["shutter", shutterPic, 80, 50],
    ["clock", () => clockPic(1335, true), 25, 25],
    ["room", () => roomPic(480, 300, jobs, false), 480, 300],
    ["moving day", () => movingRoomPic(130, 282), 130, 282],
    [
      "sky of the seven houses",
      () => weekStreetPic({ width: 195, height: 300, first: 40, high: 160, road: 280 }),
      195,
      300,
    ],
    ["road before the seven houses", () => roadPic(200, 40), 200, 40],
    ["bedroom", () => bedroomPic(20, 16, 1), 20, 16],
    ["back street", () => backStreetPic(300), 300, 66],
    ["uniform", () => extra.uniformPic("#fff", "é"), 24, 32],
    ["jar", () => extra.plumJarPic(99), 28, 32],
    ["cloth", () => clothPic(130, 50), 130, 50],
    ["lid", () => lidPic(120, 43), 120, 43],
    ["shop", () => shopPic({ color: "#abc", letter: "", open: true, size: "large" }), 37, 36],
    ["futon", () => futonSprites().fall, 88, 76],
  ])("draws the %s", (_name, make, w, h) => {
    const pic = make();
    expect([pic.w, pic.h]).toEqual([w, h]);
    expect(pic.i.some(Boolean)).toBe(true);
  });

  it("are the same every time", () => {
    expect(squarePic(130, colors).i).toEqual(squarePic(130, colors).i);
    const [a, b] = [seeded(7), seeded(7)];
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("seeded", () => {
  it.each([-5, 0, 7, 2147483647])("seed %i gives all kinds of numbers from 0 to 1", (seed) => {
    const numbers = Array.from({ length: 50 }, seeded(seed));
    expect(numbers.filter((n) => !(n >= 0 && n <= 1))).toEqual([]);
    for (const tenth of [0, 0.3, 0.6, 0.9])
      expect(numbers.some((n) => n >= tenth && n <= tenth + 0.1)).toBe(true);
  });
});
