import { describe, expect, it } from "vitest";

import { CLOUD, skyAt, skyGradient, type Rgb } from "@/lib/sky";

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

// The inks of app/globals.css (--deck-*).
const WHITE: Rgb = [255, 255, 255];
const MUTED: Rgb = [213, 222, 242];
const STATUS: Record<string, Rgb> = {
  ok: [111, 240, 214],
  caution: [255, 209, 102],
  over: [255, 151, 166],
};
const DECK: Rgb = [10, 17, 48];
const FILL: Rgb = [6, 10, 28];
const minutes = Array.from({ length: 1440 }, (_, m) => m);
const worst = (ink: Rgb, on: (sky: Rgb) => Rgb = (c) => c) =>
  Math.min(
    ...minutes.flatMap((m) => {
      const s = skyAt(m);
      return [s.top, s.mid, s.low].map((c) => contrast(ink, on(c)));
    }),
  );

describe("the sky", () => {
  it("keeps white and muted text at AA at every minute of the day", () => {
    expect(worst(WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(worst(MUTED)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps muted text at AA where the cloud is brightest", () => {
    // The shader's own arithmetic, below the middle of the sky.
    const step = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    let lowest = 21;
    for (const m of minutes) {
      const { mid, low } = skyAt(m);
      for (let y = 0.55; y <= 1; y += 0.03) {
        const cloud = CLOUD * step(0.15, 0.6, y) * (1 - step(0.78, 1, y));
        const base = over(low, mid, step(0.55, 1, y));
        const lit = base.map((v, i) => Math.min(255, v + low[i]! * cloud)) as unknown as Rgb;
        lowest = Math.min(lowest, contrast(MUTED, lit));
      }
    }
    expect(lowest).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(STATUS))("keeps %s text at AA on the panels used for it", (_, ink) => {
    expect(worst(ink, (c) => over(FILL, c, 0.42))).toBeGreaterThanOrEqual(4.5);
    expect(worst(ink, (c) => over(DECK, c, 0.6))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(STATUS))(
    "keeps %s lines and LED digits at 3:1 on the open sky",
    (_, ink) => {
      expect(worst(ink)).toBeGreaterThanOrEqual(3);
    },
  );

  it("changes gently: no visible jump from one minute to the next, midnight included", () => {
    for (const m of minutes) {
      const [a, b] = [skyAt(m), skyAt(m + 1)];
      for (const k of ["top", "mid", "low"] as const)
        for (const i of [0, 1, 2]) expect(Math.abs(a[k][i]! - b[k][i]!)).toBeLessThan(3);
    }
  });

  it("has stars at night and none by day", () => {
    expect(skyAt(0).stars).toBe(1);
    expect(skyAt(12 * 60).stars).toBe(0);
    expect(skyAt(23 * 60).stars).toBe(1);
  });

  it("wraps around midnight and gives a CSS fallback", () => {
    expect(skyAt(1440)).toEqual(skyAt(0));
    expect(skyAt(-60)).toEqual(skyAt(1380));
    expect(skyGradient(0)).toMatch(/^linear-gradient\(to bottom, rgb\(5 9 22\) 0%/);
  });
});
