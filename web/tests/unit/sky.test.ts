import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { Theme } from "@/lib/theme";
import { CLOUD, roomFor, skyAt, skyGradient, type Rgb } from "@/lib/sky";

const lin = (v: number) => {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const lum = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** `top` painted over `under` at an opacity. */
const over = (top: Rgb, under: Rgb, alpha: number): Rgb => [
  top[0] * alpha + under[0] * (1 - alpha),
  top[1] * alpha + under[1] * (1 - alpha),
  top[2] * alpha + under[2] * (1 - alpha),
];

// The inks and panels as app/globals.css really sets them, in each theme.
const css = readFileSync("app/globals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const deckOf = (selector: string) =>
  Object.fromEntries(
    [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
      .filter(([, name]) => name!.trim() === selector)
      .flatMap(([, , body]) => [...body!.matchAll(/--deck([\w-]*):\s*([^;]+);/g)])
      .map(([, name, value]) => [name!.slice(1) || "deck", value!.trim()]),
  );
/** "#rrggbb" or "rgb(r g b / a)", as a colour and an opacity. */
const paint = (value: string | undefined): { color: Rgb; alpha: number } => {
  const n = value?.startsWith("#")
    ? value.match(/[\da-f]{2}/gi)!.map((h) => parseInt(h, 16))
    : value?.match(/[\d.]+/g)?.map(Number);
  if (!n || n.length < 3) throw new Error(`not a colour: ${value}`);
  return { color: [n[0]!, n[1]!, n[2]!], alpha: n[3] ?? 1 };
};
const light = deckOf(":root");
const DECKS: Record<Theme, Record<string, string>> = {
  light,
  dark: { ...light, ...deckOf(':root[data-theme="dark"]') },
};
const minutes = Array.from({ length: 1440 }, (_, m) => m);
const worst = (theme: Theme, ink: Rgb, on: (sky: Rgb) => Rgb = (c) => c) =>
  Math.min(
    ...minutes.flatMap((m) => {
      const s = skyAt(m, theme);
      return [s.top, s.mid, s.low].map((c) => contrast(ink, on(c)));
    }),
  );

describe.each(["dark", "light"] as const)("the sky in %s mode", (theme) => {
  const deck = DECKS[theme];
  const INK = paint(deck.ink).color;
  const MUTED = paint(deck.muted).color;
  const DECK = paint(deck.deck).color;
  const FILL = paint(deck.fill);
  const STATUS = ["ok", "caution", "over"].map((s) => [s, paint(deck[s]).color] as const);

  it("keeps plain and muted text at AA at every minute of the day", () => {
    expect(worst(theme, INK)).toBeGreaterThanOrEqual(4.5);
    expect(worst(theme, MUTED)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps muted text at AA where the cloud is brightest", () => {
    // The shader's own arithmetic, below the middle of the sky.
    const step = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    let lowest = 21;
    for (const m of minutes) {
      const { mid, low } = skyAt(m, theme);
      for (let y = 0.55; y <= 1; y += 0.03) {
        const cloud = CLOUD * step(0.15, 0.6, y) * (1 - step(0.78, 1, y));
        const base = over(low, mid, step(0.55, 1, y));
        const lit = base.map((v, i) => Math.min(255, v + low[i]! * cloud)) as unknown as Rgb;
        lowest = Math.min(lowest, contrast(MUTED, lit));
      }
    }
    expect(lowest).toBeGreaterThanOrEqual(4.5);
  });

  it.each(STATUS)("keeps %s text at AA on the panels used for it", (_, ink) => {
    expect(worst(theme, ink, (c) => over(FILL.color, c, FILL.alpha))).toBeGreaterThanOrEqual(4.5);
    expect(worst(theme, ink, (c) => over(DECK, c, 0.6))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(STATUS)("keeps %s lines and LED digits at 3:1 on the open sky", (_, ink) => {
    expect(worst(theme, ink)).toBeGreaterThanOrEqual(3);
  });

  it("changes gently: no visible jump from one minute to the next, midnight included", () => {
    for (const m of minutes) {
      const [a, b] = [skyAt(m, theme), skyAt(m + 1, theme)];
      for (const k of ["top", "mid", "low"] as const)
        for (const i of [0, 1, 2]) expect(Math.abs(a[k][i]! - b[k][i]!)).toBeLessThan(3);
    }
  });
});

describe("the sky", () => {
  it("has stars at night and none by day", () => {
    expect(skyAt(0).stars).toBe(1);
    expect(skyAt(12 * 60).stars).toBe(0);
    expect(skyAt(23 * 60).stars).toBe(1);
  });

  it("wraps around midnight and gives a CSS fallback", () => {
    expect(skyAt(1440)).toEqual(skyAt(0));
    expect(skyAt(1440, "light")).toEqual(skyAt(0, "light"));
    expect(skyAt(-60)).toEqual(skyAt(1380));
    expect(skyGradient(0)).toMatch(/^linear-gradient\(to bottom, rgb\(5 9 22\) 0%/);
  });

  it("never shrinks its canvas from page to page", () => {
    const home = roomFor({ width: 300, height: 150 }, 1613, 1062);
    expect(home).toEqual({ width: 1664, height: 1152 });
    expect(roomFor(home, 1613, 329)).toEqual(home); // Calendar
    expect(roomFor(home, 1664, 1152)).toEqual(home); // exactly full
    expect(roomFor(home, 1664, 1153)).toEqual({ width: 1664, height: 1280 });
  });
});
