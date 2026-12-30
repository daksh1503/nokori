/**
 * Houses. First the quiet ones behind the plots of the town map and the landing
 * street: never bright, never a sign. Then the seven tall houses of the "7 days"
 * view, whose floors are the hours of the day.
 */
import { Pic, ditherStep, jobRamp, seeded } from "./px";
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

// ---- the seven tall houses -----------------------------------------------------------

/** The roof of a house, and the pavement and roof together, in dots. */
export const HOUSE_ROOF = 8;

/**
 * The sky behind the houses runs like the floors: night, dawn, noon, evening,
 * night. top: where the roofs begin. high: the height of all 24 hours.
 */
export function dayWallPic(W: number, H: number, top: number, high: number): Pic {
  const p = new Pic(W, H);
  for (let y = 0; y < H; y++) {
    const hour = Math.max(0, Math.min(11.999, ((y - top - HOUSE_ROOF) / high) * 12));
    for (let x = 0; x < W; x++) p.dot(x, y, "hr" + ditherStep(hour, x, y));
  }
  const random = seeded(12);
  for (let k = 0; k < 26; k++) {
    const early = random() < 0.6;
    const y = early ? random() * (top + high * 0.18) : top + high * (0.9 + random() * 0.1);
    p.dot((random() * W) | 0, y, "lamp0");
  }
  const y1 = top + high + HOUSE_ROOF;
  p.rect(0, y1, W, H - y1, "con1")
    .rect(0, y1, W, 1, "con3")
    .rect(0, y1 + 17, W, 1, "con0")
    .rect(0, y1 + 18, W, 2, "con3")
    .rect(0, y1 + 20, W, H, "asp1")
    .dither(0, y1 + 20, W, H - y1 - 20, "asp2", 0.3);
  p.lamp.fill(0.9);
  return p;
}

const HOUSE_WALLS = [
  ["pla1", "pla2"],
  ["cor1", "cor2"],
  ["wood1", "wood2"],
  ["con1", "con2"],
] as const;

/** One tall house, w × (high + 9). kind changes its wall; today has a golden ridge. */
export function houseWallPic(w: number, high: number, kind: number, today: boolean): Pic {
  const p = new Pic(w, high + HOUSE_ROOF + 1);
  const [wall, dark] = HOUSE_WALLS[((kind % 4) + 4) % 4];
  houseRoof(p, w);
  p.rect(1, 8, w - 2, high, "ink0").rect(2, 8, w - 4, high, wall);
  p.dither(2, 8, w - 4, high, dark, (u) => 0.18 + (u > 0.75 ? 0.4 : 0));
  for (let floor = 0; floor < 8; floor++) houseFloor(p, floor, high, dark);
  const mid = w >> 1;
  const d = high + 8;
  p.rect(mid - 4, d - 11, 8, 11, "wood5")
    .rect(mid - 3, d - 10, 6, 10, "rust1")
    .dot(mid + 1, d - 5, "met0");
  if (today) p.rect(0, 0, w, 2, "must1").rect(0, 0, w, 1, "must0");
  p.lamp.fill(0.55);
  return p;
}

function houseRoof(p: Pic, w: number): void {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < w; x++) {
      const c = x % 5;
      const tile = y === 6 || y % 4 === 3 || c === 4 ? 3 : c === 1 ? 0 : 1;
      p.dot(x, y, y === 7 ? "ink0" : "tile" + tile);
    }
  }
}

/** A floor is three hours high. The lowest one has the door instead of a window. */
function houseFloor(p: Pic, floor: number, high: number, dark: string): void {
  const w = p.w;
  const y = 8 + Math.round((floor / 8) * high);
  const h = Math.round((high / 24) * 3);
  if (floor) p.rect(1, y, w - 2, 1, floor % 2 ? dark : "wood5");
  if (h <= 10 || floor === 7) return;
  const top = y + ((h - 6) >> 1);
  // one window on a narrow house, three on a wide one
  for (const x of w > 40 ? [w >> 2, w >> 1, w - (w >> 2)].map((mid) => mid - 4) : [(w >> 1) - 4]) {
    p.rect(x, top, 8, 6, "wood4")
      .rect(x + 1, top + 1, 6, 4, "wof1")
      .rect(x + 1, top + 1, 6, 1, "wof2");
    p.rect(x + 4, top + 1, 1, 4, "wood4");
  }
}

/** The lit room of one shift in the job's colour; someone stands in it if there is room below its label. */
export function litRoomPic(w: number, hgt: number, color: string, someone = hgt > 15): Pic {
  const p = new Pic(w, hgt);
  const J = jobRamp(color);
  p.rect(0, 0, w, hgt, "ink0")
    .rect(1, 1, w - 2, hgt - 2, J + 1)
    .rect(1, 1, w - 2, 1, J + 0)
    .rect(1, 1, 1, hgt - 2, J + 0)
    .rect(w - 2, 2, 1, hgt - 3, J + 2);
  p.rect(3, 5, w - 6, hgt - 8, "lamp1");
  p.dither(3, 5, w - 6, hgt - 8, "lamp0", (u, v) => 1 - v);
  for (let x = 3; x < w - 3; x += 3) p.rect(x, 4, 2, 2, J + 1);
  if (someone) {
    const x = (w >> 1) - 3,
      y = hgt - 3;
    p.rect(x + 1, y - 9, 5, 5, "hair1")
      .rect(x + 2, y - 7, 3, 3, "skin0")
      .rect(x, y - 4, 7, 4, J + 2);
    p.rect(3, y, w - 6, 1, "wood3");
  }
  return p;
}
