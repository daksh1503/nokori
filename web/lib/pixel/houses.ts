/**
 * The quiet houses behind the plots of the town map and the landing street: never
 * bright, never a sign. The seven tall ones of "7 days" are in day-house.ts.
 */
import { Pic, seeded } from "./px";
import { corrugated, planks, roofTiles } from "./town";

type Random = () => number;
type BackHouse = (p: Pic, x: number, b: number, w: number, h: number, random: Random) => void;

// ---- the backs of the town --------------------------------------------------------

function snowRoof(p: Pic, x: number, y: number, w: number, h: number): void {
  for (let a = 0; a < w; a++) {
    const d = Math.max(
      1,
      Math.round(h * 0.45 + Math.sin((x + a) * 0.6) * 1.1 + Math.sin((x + a) * 0.23) * 0.9),
    );
    p.rect(x + a, y, 1, d, "cloth0").dot(x + a, y + d, "cloth2");
  }
}

function backWindow(
  p: Pic,
  x: number,
  a: number,
  c: number,
  w: number,
  h: number,
  lit: boolean,
): void {
  p.rect(x + a - 1, c - 1, w + 2, h + 2, "far3");
  p.rect(x + a, c, w, h, lit ? "win1" : "wof1").rect(x + a, c, w, 1, lit ? "win0" : "wof0");
  if (w > 4) p.rect(x + a + (w >> 1), c, 1, h, "far3");
}

const plasterHouse: BackHouse = (p, x, b, w, h, R) => {
  const y = b - h;
  p.rect(x + 1, y + 5, w - 2, h - 5, "pla2");
  p.dither(x + 1, y + 5, w - 2, h - 5, "pla3", (u) => u * 0.5 - 0.1);
  p.rect(x + 1, y + 5, 1, h - 5, "wood4")
    .rect(x + w - 2, y + 5, 1, h - 5, "wood4")
    .rect(x + 1, y + 6 + (h >> 1), w - 2, 1, "wood4");
  roofTiles(p, x - 1, y, w + 2, 6, { slope: 0.5 });
  snowRoof(p, x + 1, y, w - 2, 5);
  p.rect(x - 1, y + 6, w + 2, 1, "far3");
  backWindow(p, x, 4, y + 9, Math.min(8, w - 8), 4, R() < 0.5);
  if (w > 19) backWindow(p, x, w - 9, y + 9, 5, 4, R() < 0.4);
  if (h > 22) backWindow(p, x, 5, y + 18, 5, 4, R() < 0.6);
};

const ironHouse: BackHouse = (p, x, b, w, h, R) => {
  const y = b - h;
  corrugated(p, x, y + 2, w, h - 2);
  p.dither(x, y + 2, w, h - 2, "cor3", (u) => 0.18 + u * 0.3);
  p.rect(x - 1, y, w + 2, 2, "cloth0").rect(x - 1, y + 2, w + 2, 1, "far3");
  for (let c = y + 6; c < b - 6; c += 9) {
    backWindow(p, x, 3, c, 5, 4, R() < 0.5);
    if (w > 16) backWindow(p, x, w - 8, c, 5, 4, R() < 0.4);
    p.rect(x, c + 5, w, 1, "con3");
  }
  p.rect(x, y + 2, 1, h - 2, "cor3").rect(x + w - 1, y + 2, 1, h - 2, "cor3");
};

const woodenHouse: BackHouse = (p, x, b, w, h, R) => {
  const y = b - h;
  planks(p, x, y + 5, w, h - 5, 3, 4);
  roofTiles(p, x - 1, y, w + 2, 6, { slope: 0.3 });
  snowRoof(p, x, y, w, 4);
  p.rect(x - 1, y + 6, w + 2, 1, "wood5");
  backWindow(p, x, (w >> 1) - 3, y + 9, 7, 4, R() < 0.6);
};

const flatsBlock: BackHouse = (p, x, b, w, h, R) => {
  const y = b - h;
  p.rect(x, y, w, h, "far1")
    .rect(x, y, 1, h, "far0")
    .rect(x + w - 2, y, 2, h, "far2");
  p.rect(x - 1, y - 1, w + 2, 2, "cloth0").rect(x - 1, y + 1, w + 2, 1, "far3");
  if (w > 14)
    p.rect(x + 3, y - 5, 6, 4, "far2")
      .rect(x + 3, y - 6, 6, 1, "cloth0")
      .rect(x + 4, y - 1, 1, 1, "far3");
  for (let c = y + 4; c < b - 4; c += 7)
    for (let a = 3; a < w - 5; a += 7) backWindow(p, x, a, c, 3, 3, R() < 0.35);
};

/** A low wall with a snowy hedge behind it. */
const wallAndHedge: BackHouse = (p, x, b, w, _h, R) => {
  p.rect(x, b - 7, w, 7, "con2")
    .rect(x, b - 7, w, 1, "cloth0")
    .dither(x, b - 6, w, 6, "con3", 0.25);
  for (let c = 3; c < w; c += 6) p.rect(x + c, b - 6, 1, 6, "con3");
  const top = b - 7 - (4 + ((R() * 5) | 0));
  for (let a = 0; a < w; a++) {
    const t = Math.round(top + Math.sin((x + a) * 0.9) * 1.2 + Math.sin((x + a) * 0.31) * 1.5);
    p.rect(x + a, t, 1, b - 7 - t, "grn3")
      .rect(x + a, t, 1, 1, "cloth0")
      .dot(x + a, t + 1, (x + a) % 3 ? "grn2" : "cloth1");
  }
};

const BACK_HOUSES = [plasterHouse, ironHouse, woodenHouse, flatsBlock, wallAndHedge];

/** One house of kind 0 to 4 (plaster, iron, wood, flats, wall with hedge). */
export function backHouse(
  p: Pic,
  x: number,
  b: number,
  w: number,
  h: number,
  kind: number,
  random: Random,
): void {
  BACK_HOUSES[kind](p, x, b, w, h, random);
}

/** The town behind the landing street: W dots wide, 66 high, repeats sideways. */
export function backStreetPic(W: number): Pic {
  const p = new Pic(W, 66);
  const R = seeded(77);
  let last = -1;
  for (let x = 0; x < W - 8;) {
    let k = (R() * 5) | 0;
    if (k === last) k = (k + 2) % 5;
    last = k;
    const wide = Math.min(W - x, [30, 34, 24, 26, 30][k] + ((R() * 8) | 0));
    const high = ([44, 54, 36, 62, 22][k] + R() * 6 - 3) | 0;
    backHouse(p, x, 66, wide, Math.min(58, high), k, R);
    x += wide + (R() < 0.4 ? 4 : 1);
  }
  p.lamp.fill(0.5);
  return p.shade(0, 0, W, 66, 1);
}
