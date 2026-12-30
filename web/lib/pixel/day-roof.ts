/** Seven different roofs for the seven houses of "7 days", Monday to Sunday. */
import type { Pic } from "./px";
import { roofTiles } from "./town";

/** Paints a roof w dots wide into the top h dots of a house. */
type Roof = (p: Pic, w: number, h: number) => void;

const eave = (p: Pic, w: number, h: number) => p.rect(0, h - 1, w, 1, "ink0");

/** A tiled roof with a ridge. */
const ridge: Roof = (p, w, h) => {
  const y = h > 14 ? 5 : 3;
  const slope = w > 40 ? 0.7 : 0.35;
  roofTiles(p, 0, y, w, h - y - 1, { slope });
  const cut = Math.round((h - y - 1) * slope);
  p.rect(cut - 1, y - 2, w - cut * 2 + 2, 2, "tile2").rect(
    cut - 1,
    y - 2,
    w - cut * 2 + 2,
    1,
    "tile0",
  );
  eave(p, w, h);
};

/** Flat, with a water tank and an aerial. */
const tank: Roof = (p, w, h) => {
  parapet(p, w, h);
  const x = Math.round(w * 0.2);
  const size = w > 40 ? 13 : 9;
  p.rect(x, h - 13, size, 7, "ink0").rect(x + 1, h - 12, size - 2, 5, "met1");
  p.rect(x + 1, h - 12, size - 2, 1, "met0").rect(x + size - 3, h - 11, 2, 4, "met2");
  p.rect(x + 1, h - 6, 1, 2, "met4").rect(x + size - 2, h - 6, 1, 2, "met4");
  aerial(p, Math.round(w * 0.75), h - 4, Math.min(h - 4, 11));
};

/** One slope of rusty tin, and a chimney. */
const tin: Roof = (p, w, h) => {
  const x = Math.round(w * 0.68);
  p.rect(x, h - 12, 5, 9, "ink0")
    .rect(x + 1, h - 12, 3, 9, "con3")
    .rect(x + 1, h - 12, 1, 9, "con1");
  for (let a = 0; a < w; a++) {
    const y = h - 3 - Math.round((a / w) * (h > 14 ? 9 : 6));
    p.rect(a, y, 1, h - y, a % 4 === 0 ? "wood3" : a % 4 === 1 ? "rust0" : "rust1");
    p.dot(a, y, "rust0");
  }
  p.rect(x, h - 13, 5, 1, "ink0");
  eave(p, w, h);
};

/** Flat, with a railing and the washing of the whole house. */
const laundry: Roof = (p, w, h) => {
  parapet(p, w, h);
  const [from, to] = [2, w - 4];
  for (const x of [from, to]) p.rect(x, h - 13, 1, 9, "met3");
  p.rect(from, h - 13, to - from, 1, "met1");
  const sheets = ["cloth0", "wat0", "cloth1", "pink0"];
  for (let x = from + 2, k = 0; x < to - 5; x += w > 40 ? 11 : 6, k++) {
    const wide = w > 40 ? 9 : 5;
    p.rect(x, h - 12, wide, 6 - (k % 2), sheets[k % 4]!).rect(x + wide - 1, h - 12, 1, 5, "cloth2");
  }
};

/** The curved gable of a bathhouse, and its tall chimney. */
const bathhouse: Roof = (p, w, h) => {
  const x = Math.round(w * 0.8);
  p.rect(x, 0, 4, h, "con1")
    .rect(x, 0, 1, h, "con0")
    .rect(x + 3, 0, 1, h, "con3")
    .rect(x, 2, 4, 1, "red1");
  for (let a = 0; a < w; a++) {
    const u = (a - (w - 1) / 2) / (w / 2);
    const up = Math.round((h - 5) * Math.max(0, Math.cos(u * Math.PI * 0.62)) ** 1.6);
    const y = h - 3 - up;
    p.rect(a, y, 1, h - y, "tile3").rect(a, y, 1, 3, a % 4 ? "tile1" : "tile0");
    if (up > 6) p.rect(a, y + 4, 1, h - y - 5, "pla1");
  }
  const mid = w >> 1;
  if (h > 11) p.rect(mid - 2, h - 5, 4, 3, "wood3").rect(mid - 1, h - 5, 2, 2, "must1");
  eave(p, w, h);
};

/** A steep gable with a round window. */
const gable: Roof = (p, w, h) => {
  const half = w / 2;
  for (let a = 0; a < w; a++) {
    const far = Math.abs(a - half + 0.5) / half;
    const y = Math.round(far * (h - 3));
    p.rect(a, y, 1, h - y, "cloth1").rect(a, y, 1, Math.min(3, h - y), a < half ? "nav0" : "nav1");
    p.dot(a, y + 3, "nav2");
  }
  const mid = Math.floor(half);
  p.rect(mid - 2, h - 7, 5, 4, "nav2")
    .rect(mid - 1, h - 7, 3, 4, "wof1")
    .rect(mid - 1, h - 7, 3, 1, "wof0");
  eave(p, w, h);
};

/** A terrace with plants, a hut for the stairs, and a sunshade. */
const garden: Roof = (p, w, h) => {
  const hut = Math.round(w * 0.36);
  p.rect(w - hut - 2, h - 12, hut, 9, "ink0").rect(w - hut - 1, h - 11, hut - 2, 8, "met0");
  p.rect(w - hut - 1, h - 11, hut - 2, 1, "cloth0").rect(w - hut + 1, h - 9, 4, 6, "met3");
  parapet(p, w, h);
  for (let x = 2, k = 0; x < w - hut - 5; x += 5, k++) {
    p.rect(x, h - 7 - (k % 2) * 2, 4, 4 + (k % 2) * 2, "grn2").rect(
      x,
      h - 8 - (k % 2) * 2,
      2,
      2,
      "grn1",
    );
  }
};

function parapet(p: Pic, w: number, h: number): void {
  p.rect(0, h - 4, w, 4, "ink0")
    .rect(1, h - 4, w - 2, 1, "con0")
    .rect(1, h - 3, w - 2, 2, "con2");
}

function aerial(p: Pic, x: number, foot: number, high: number): void {
  p.rect(x, foot - high, 1, high, "ink1");
  p.rect(x - 3, foot - high + 1, 7, 1, "ink1").rect(x - 2, foot - high + 3, 5, 1, "ink1");
}

export const SHAPED_ROOFS: readonly Roof[] = [ridge, tank, tin, laundry, bathhouse, gable, garden];

/** Snow on everything that is highest: no time left on this day. */
export function snowCap(p: Pic, h: number, seed: number): void {
  for (let x = 0; x < p.w; x++) {
    let y = 0;
    while (y < h - 1 && !p.i[y * p.w + x]) y++;
    const deep = Math.round(3 + 0.9 * Math.sin(x * 0.55 + seed) + 0.8 * Math.sin(x * 0.21 + seed));
    p.rect(x, Math.max(0, y - 1), 1, deep, "cloth0").dot(x, Math.max(0, y - 1) + deep, "cloth2");
  }
}
