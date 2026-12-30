/**
 * What the street is built of: roofs, walls, windows, the two shops, lamps and
 * poles, and what stands behind them (sky, hills, sleeping houses).
 *
 * In these functions x is the left edge of a thing and b the height of the
 * ground it stands on. The picture is always the first argument.
 */
import { Pic, ditherStep, jobRamp, once, outline, seeded, spr } from "./px";
import { SPRITE_KEY } from "./sprites";

/** The long street of wide screens: its size, and the height of its pavement. */
export const BLOCK_WIDTH = 540;
export const BLOCK_HEIGHT = 260;
export const BLOCK_GROUND = 150;

// ---- roofs, walls, windows -----------------------------------------------------

/** Which of the five tile shades a dot has: col 0 to 5 across, row 0 to 4 down a tile. */
function tileShade(col: number, row: number): number {
  if (row === 4) return col === 0 || col === 5 ? 4 : 3;
  if (col === 1) return row < 2 ? 0 : 1;
  if (col === 2) return 1;
  return col === 5 ? 3 : 2;
}

/** Rows of pan tiles, lit from the left. slope cuts the upper corners off. */
export function roofTiles(
  p: Pic,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { slope?: number } = {},
): void {
  for (let r = 0; r * 5 < h; r++) {
    const cut = o.slope ? Math.round((h - r * 5) * o.slope) : 0;
    for (let c = cut; c < w - cut; c++) {
      for (let v = 0; v < 5 && r * 5 + v < h; v++)
        p.dot(x + c, y + r * 5 + v, "tile" + tileShade(c % 6, v));
    }
  }
}

/** A wall of upright planks. shade is the lightest wood shade used, step the width of a plank. */
export function planks(
  p: Pic,
  x: number,
  y: number,
  w: number,
  h: number,
  shade = 1,
  step = 5,
): void {
  for (let c = 0; c < w; c++) {
    const k = c % step;
    p.rect(x + c, y, 1, h, "wood" + (k === 0 ? shade + 2 : k === 1 ? shade : shade + 1));
  }
  const random = seeded(x * 7 + y + 3);
  for (let n = 0; n < (w * h) / 60; n++) {
    const a = x + ((random() * w) | 0);
    const b = y + ((random() * h) | 0);
    p.rect(a, b, 1, Math.min(3, y + h - b), "wood" + (shade + 2));
  }
}

/** A wall of painted corrugated iron. */
export function corrugated(p: Pic, x: number, y: number, w: number, h: number): void {
  for (let c = 0; c < w; c++) p.rect(x + c, y, 1, h, "cor" + [0, 1, 1, 2][c % 4]);
}

/** A window, with or without a light behind it. */
export function windowPane(
  p: Pic,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
  frame: string,
): void {
  const n = lit ? "win" : "wof";
  p.box(x, y, w, h, frame).rect(x + 1, y + 1, w - 2, h - 2, n + 1);
  p.dither(x + 1, y + 1, w - 2, h - 2, n + 0, (u, v) => 0.75 - v);
  p.dither(x + 1, y + 1, w - 2, h - 2, n + 2, (u, v) => v * 1.1 - 0.45);
  if (!lit) p.line(x + 2, y + h - 3, x + Math.min(w, h) - 3, y + 2, n + 0);
}

// ---- the block of flats --------------------------------------------------------

/** The old flats at the left end of the wide street, 100 wide and 104 high. */
export function apartment(p: Pic, x: number, b: number): void {
  const y = b - 104;
  apartmentShell(p, x, y);
  apartmentUpstairs(p, x, y);
  apartmentDoors(p, x, y);
  apartmentStairs(p, x, y, b);
  p.pool(x + 27, y + 40, 22, 18, 0.7).pool(x + 84, b - 24, 22, 20, 0.9);
}

function apartmentShell(p: Pic, x: number, y: number): void {
  corrugated(p, x + 4, y + 14, 92, 90);
  p.rect(x + 4, y + 57, 92, 3, "con3").rect(x + 4, y + 56, 92, 1, "con1");
  roofTiles(p, x, y, 100, 15, { slope: 0.35 });
  p.rect(x + 5, y - 2, 90, 2, "tile1").rect(x + 5, y, 90, 1, "tile3");
  p.rect(x, y + 15, 100, 2, "wood4");
  p.shade(x + 4, y + 17, 92, 4, 0.4);
}

/** Two windows and the balcony rail in front of them. */
function apartmentUpstairs(p: Pic, x: number, y: number): void {
  for (const [i, ox] of [
    [0, 9],
    [1, 53],
  ]) {
    windowPane(p, x + ox, y + 24, 34, 24, i === 0, "met1");
    p.rect(x + ox + 16, y + 24, 2, 24, "met1");
    if (i === 0) {
      p.rect(x + ox + 1, y + 25, 5, 22, "win2");
      p.dither(x + ox + 1, y + 25, 5, 22, "win3", 0.4);
    } else p.rect(x + ox + 26, y + 25, 7, 22, "wof0");
  }

  p.rect(x + 6, y + 44, 86, 2, "met2").rect(x + 6, y + 44, 86, 1, "met0");
  for (let c = 0; c < 86; c += 4) p.rect(x + 6 + c, y + 46, 1, 10, "met2");
  p.rect(x + 6, y + 55, 86, 1, "met3");
}

function apartmentDoors(p: Pic, x: number, y: number): void {
  for (const [i, ox] of [
    [0, 10],
    [1, 58],
  ]) {
    p.rect(x + ox, y + 68, 16, 36, "wood3").box(x + ox - 1, y + 67, 18, 37, "wood5");
    p.rect(x + ox + 1, y + 69, 14, 34, i ? "rust0" : "rust1");
    p.rect(x + ox + 1, y + 69, 2, 34, i ? "wood1" : "rust0");
    p.rect(x + ox + 12, y + 86, 2, 3, "met1");
    p.rect(x + ox + 5, y + 78, 6, 2, "ink1");
    p.tiny(i ? "2" : "1", x + ox + 6, y + 70, "sgn0");
    windowPane(p, x + ox + 20, y + 72, 18, 14, i === 1, "met1");
    p.rect(x + ox + 29, y + 73, 1, 12, "met1");
    for (let c = 0; c < 18; c += 3) p.rect(x + ox + 20 + c, y + 72, 1, 14, "met3");
    p.rect(x + ox + 22, y + 90, 9, 12, "met1")
      .rect(x + ox + 22, y + 90, 9, 1, "met0")
      .rect(x + ox + 30, y + 91, 1, 11, "met2")
      .rect(x + ox + 24, y + 93, 4, 3, "met3");
  }
}

/** The drain pipe, the foot of the wall and the iron stairs. */
function apartmentStairs(p: Pic, x: number, y: number, b: number): void {
  p.rect(x + 49, y + 17, 2, 87, "con2").rect(x + 49, y + 17, 1, 87, "con0");
  for (const v of [30, 62, 90]) p.rect(x + 48, y + v, 4, 1, "con4");
  p.rect(x + 4, b - 3, 92, 3, "con3").dither(x + 4, b - 6, 92, 4, "cor3", 0.4);

  for (let k = 0; k < 11; k++) {
    p.rect(x + 96 + k, y + 58 + k * 4, 7, 1, "rust0").rect(
      x + 96 + k,
      y + 59 + k * 4,
      7,
      1,
      "rust1",
    );
  }
  p.line(x + 97, y + 48, x + 109, y + 92, "met3");
  p.line(x + 96, y + 57, x + 107, y + 103, "rust1");
  p.line(x + 103, y + 57, x + 113, y + 103, "rust1");
}

// ---- the noodle shop -------------------------------------------------------------

/** The noodle shop of the wide street, 88 wide and 112 high. isOpen: its sign says so. */
export function noodleShop(p: Pic, x: number, b: number, isOpen = false): void {
  const y = b - 112;
  noodleUpstairs(p, x, y);
  noodleGroundFloor(p, x, y, b);
  noodleLampSign(p, x + 85, y + 20, isOpen);
  noodleCrates(p, x, b);
  p.pool(x + 44, b - 22, 58, 32, 1.35).pool(x + 44, b + 6, 62, 22, 1.5);
  if (isOpen) p.pool(x + 94, y + 46, 26, 36, 0.8);
}

/** The owner's rooms, the roof, a fan coil unit and the eave over the shop. */
function noodleUpstairs(p: Pic, x: number, y: number): void {
  const w = 88;
  p.rect(x + 2, y + 17, w - 4, 38, "pla1");
  p.dither(x + 2, y + 17, w - 4, 38, "pla2", (u, v) => v * 0.8 - 0.25);
  for (const c of [2, 24, 63, w - 5])
    p.rect(x + c, y + 17, 3, 38, "wood4").rect(x + c, y + 17, 1, 38, "wood3");
  roofTiles(p, x - 3, y, w + 6, 16, { slope: 0.5 });
  p.rect(x + 5, y - 3, w - 10, 3, "tile2").rect(x + 5, y - 3, w - 10, 1, "tile0");
  for (let c = 0; c < w - 10; c += 6) p.rect(x + 5 + c, y - 2, 1, 2, "tile4");
  p.rect(x - 3, y + 16, w + 6, 2, "wood5");
  p.shade(x + 2, y + 18, w - 4, 5, 0.3);
  windowPane(p, x + 27, y + 24, 36, 24, true, "wood3");
  for (const c of [35, 44, 53]) p.rect(x + c, y + 24, 1, 24, "wood3");
  p.rect(x + 27, y + 32, 36, 1, "wood3").rect(x + 27, y + 40, 36, 1, "wood3");
  p.rect(x + 25, y + 46, 40, 1, "wood2");
  for (let c = 0; c < 40; c += 3) p.rect(x + 25 + c, y + 47, 1, 6, "wood3");
  p.rect(x + 25, y + 53, 40, 1, "wood4");

  p.rect(x + 68, y + 38, 14, 12, "con1")
    .box(x + 68, y + 38, 14, 12, "con3")
    .rect(x + 69, y + 39, 12, 1, "con0");
  for (const [a, c] of [
    [3, 3],
    [4, 2],
    [5, 2],
    [6, 3],
    [3, 4],
    [6, 4],
    [3, 5],
    [4, 6],
    [5, 6],
    [6, 5],
  ])
    p.dot(x + 69 + a, y + 39 + c, "con4");
  p.dot(x + 73, y + 43, "con5").dot(x + 74, y + 43, "con5");
  p.rect(x + 68, y + 50, 14, 1, "met3");

  roofTiles(p, x - 5, y + 55, w + 10, 11, { slope: 0.4 });
  p.rect(x - 5, y + 66, w + 10, 1, "tile4").rect(x - 5, y + 67, w + 10, 2, "wood4");
}

/** Dark boards, sliding doors with warm light, people at the counter. */
function noodleGroundFloor(p: Pic, x: number, y: number, b: number): void {
  const w = 88;
  planks(p, x + 1, y + 69, w - 2, 43, 2, 4);
  p.rect(x + 1, y + 69, w - 2, 3, "wood5");
  const gx = x + 9,
    gy = y + 72;
  p.rect(gx, gy, 70, 38, "win1");
  p.dither(gx, gy, 70, 38, "win0", (u, v) => 1 - v * 1.3);
  p.dither(gx, gy + 14, 70, 24, "win2", (u, v) => v * 0.7);
  for (const [a, h] of [
    [8, 15],
    [27, 13],
    [47, 16],
  ]) {
    p.rect(gx + a + 2, gy + 38 - h - 6, 6, 6, "win3")
      .rect(gx + a + 1, gy + 38 - h - 5, 8, 4, "win3")
      .rect(gx + a, gy + 38 - h + 1, 10, h - 1, "win3");
  }
  p.rect(gx, gy + 31, 70, 1, "win3");
  for (const c of [0, 17, 34, 35, 52, 69]) p.rect(gx + c, gy, 1, 38, "wood4");
  for (const c of [6, 12, 23, 29, 41, 47, 58, 64]) p.rect(gx + c, gy, 1, 26, "wood3");
  p.rect(gx, gy + 26, 70, 1, "wood4").rect(gx, gy + 37, 70, 3, "wood4");
  p.rect(gx + 31, gy + 22, 2, 5, "wood1").rect(gx + 37, gy + 22, 2, 5, "wood1");
  p.box(gx - 1, gy - 1, 72, 40, "wood5");
  p.rect(x + 1, b - 3, w - 2, 3, "con3").rect(x + 1, b - 3, w - 2, 1, "con1");
  p.shade(x + 1, y + 69, w - 2, 9, 0.3);
}

/** The upright lamp sign on the corner: "open for business", or dark and "closed for now". */
function noodleLampSign(p: Pic, x: number, y: number, isOpen: boolean): void {
  p.rect(x - 2, y + 8, 3, 2, "met3").rect(x - 2, y + 40, 3, 2, "met3");
  p.rect(x, y, 20, 53, "met4");
  if (!isOpen) {
    p.rect(x + 1, y + 1, 18, 51, "cloth2").rect(x + 1, y + 1, 1, 51, "cloth1");
    p.sign("準備中", x + 2, y + 2, "ink0", true);
    return;
  }
  p.rect(x + 1, y + 1, 18, 51, "sgn0");
  p.dither(
    x + 1,
    y + 1,
    18,
    51,
    "sgn1",
    (u, v) => Math.abs(v - 0.5) * 1.3 - 0.25 + (u > 0.8 ? 0.3 : 0),
  );
  p.sign("営業中", x + 2, y + 2, "redl", true);
}

/** Bottle crates and a red can of heating oil. */
function noodleCrates(p: Pic, x: number, b: number): void {
  const w = 88;
  for (let k = 0; k < 2; k++) {
    const cy = b - 11 * (k + 1);
    p.rect(x + w + 2, cy, 18, 11, "must1")
      .box(x + w + 2, cy, 18, 11, "must3")
      .rect(x + w + 3, cy + 1, 16, 1, "must0");
    for (let c = 0; c < 3; c++) p.rect(x + w + 5 + c * 5, cy + 4, 3, 4, "must3");
  }
  p.rect(x - 11, b - 13, 10, 13, "red1")
    .box(x - 11, b - 13, 10, 13, "red2")
    .rect(x - 10, b - 12, 2, 11, "red0")
    .rect(x - 8, b - 16, 4, 3, "red1")
    .rect(x - 3, b - 15, 2, 2, "cloth0");
}

/** The curtain over the noodle shop's door in the job's colour: four pictures of a light wind. */
export function curtainFrames(color: string): Pic[] {
  const ramp = jobRamp(color);
  const strips = [..."ラーメン"].map((ch) => curtainStrip(ch, ramp));
  return [0, 1, 2, 3].map((frame) => {
    const p = new Pic(76, 24);
    p.rect(0, 1, 76, 2, "wood1").rect(0, 3, 76, 1, "wood3");
    p.rect(0, 0, 2, 5, "wood3").rect(74, 0, 2, 5, "wood3");
    strips.forEach((strip, k) => hangStrip(p, strip, 3 + k * 18, (frame / 4) * 6.283 + k * 0.9));
    return p;
  });
}

function curtainStrip(ch: string, ramp: string): Pic {
  const p = new Pic(17, 21);
  p.rect(0, 0, 17, 21, ramp + 1)
    .rect(0, 0, 1, 21, ramp + 0)
    .rect(16, 0, 1, 21, ramp + 2)
    .rect(0, 19, 17, 2, ramp + 2);
  p.dither(9, 0, 7, 21, ramp + 2, (u) => (u - 0.3) * 0.5);
  return p.sign(ch, 1, 2, "cloth0");
}

/** Copies a strip of cloth row by row; the lower rows swing further. */
function hangStrip(p: Pic, strip: Pic, x: number, phase: number): void {
  for (let y = 0; y < strip.h; y++) {
    const swing = Math.round(Math.sin(phase) * (y / 20) * 1.2 + (y > 14 ? 0.2 : 0));
    for (let a = 0; a < strip.w; a++) {
      const n = strip.i[y * strip.w + a];
      if (n) p.dot(x + a + swing, 3 + y, n);
    }
  }
}

// ---- the convenience store ----------------------------------------------------------

const bikeSprite = /* @__PURE__ */ once(() =>
  outline(
    spr(
      `
...............mm..
..nnn...........m..
...m............m..
...mm.........mmm..
....m........mm.m..
....mrrrrrrrrm..m..
....mr......rm..m..
..MMMmr....rMMMM...
.M..MMmr..rMmm..M..
M...M.Mmr.r.Mm...M.
M...M..mrrM..m...M.
M...mmmmMMM..M...M.
.M.....M.M......M..
..M...M...M....M...
...MMM.....MMMM....`,
      SPRITE_KEY,
    ),
    "ink0",
  ),
);

/** The convenience store of the wide street in the job's colour, 116 wide and 78 high. */
export function convenienceStore(p: Pic, x: number, b: number, color: string): void {
  const y = b - 78;
  const ramp = jobRamp(color);
  storeRoofAndSign(p, x, y, ramp);
  storeInside(p, x, y + 29, ramp);
  storeFront(p, x, y + 29, b);
  p.pool(x + 58, b - 20, 82, 44, 1.6).pool(x + 56, b + 8, 84, 30, 1.9);
  p.put(bikeSprite(), x + 60, b - 9);
}

function storeRoofAndSign(p: Pic, x: number, y: number, J: string): void {
  const w = 116;
  p.rect(x, y + 6, w, 72, "con1");
  p.rect(x + w - 6, y + 6, 6, 72, "con2");
  p.rect(x - 2, y, w + 4, 6, "con2")
    .rect(x - 2, y, w + 4, 1, "con0")
    .rect(x - 2, y + 5, w + 4, 1, "con4");
  p.rect(x + 78, y - 12, 26, 12, "con2")
    .box(x + 78, y - 12, 26, 12, "con4")
    .rect(x + 79, y - 11, 24, 1, "con0");
  for (let c = 0; c < 5; c++) p.rect(x + 82 + c * 4, y - 8, 2, 6, "con4");

  p.rect(x, y + 6, w, 22, "sgn0")
    .rect(x, y + 6, w, 3, J + 1)
    .rect(x, y + 6, w, 1, J + 0)
    .rect(x, y + 24, w, 4, J + 1)
    .rect(x, y + 27, w, 1, J + 2)
    .rect(x, y + 21, w, 1, J + 1);
  p.dither(x, y + 9, w, 12, "sgn1", (u) => Math.abs(u - 0.5) * 0.9 - 0.2);
  p.sign("コンビニ", x + 28, y + 7, "sgi");
  p.rect(x + 9, y + 9, 12, 12, J + 1).rect(x + 8, y + 11, 14, 8, J + 1);
  p.tiny("24", x + 11, y + 12, "sgn0");
}

/** Bright shelves, the drinks fridge and the counter with its steamer. */
function storeInside(p: Pic, x: number, gy: number, J: string): void {
  const w = 116;
  const gh = 46;
  const R = seeded(77);
  p.rect(x + 4, gy, w - 10, gh, "cool1");
  p.dither(x + 4, gy, w - 10, 16, "cool0", (u, v) => 1.1 - v);
  for (let k = 0; k < 4; k++) p.rect(x + 10 + k * 26, gy + 1, 16, 2, "lamp0");
  const goods = ["pink1", "must1", "grn2", "nav0", "red0", "wat1", "cloth0", "rust0", J + 1];
  for (let r = 0; r < 4; r++) {
    const sy = gy + 13 + r * 7;
    for (let c = 0; c < 36;) {
      const n = 2 + ((R() * 2) | 0),
        g = goods[(R() * goods.length) | 0];
      p.rect(x + 7 + c, sy + (R() < 0.3 ? 1 : 0), n, 5, g).rect(x + 7 + c, sy + 1, 1, 1, "cloth0");
      c += n + (R() < 0.2 ? 2 : 0);
    }
    p.rect(x + 6, sy + 5, 39, 1, "cool2").rect(x + 6, sy + 6, 39, 1, "cool3");
  }

  p.rect(x + 82, gy + 8, 24, 36, "cool0").box(x + 82, gy + 8, 24, 36, "cool3");
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 9; c++) p.rect(x + 84 + c * 2, gy + 11 + r * 8, 1, 5, goods[(R() * 8) | 0]);
    p.rect(x + 83, gy + 16 + r * 8, 22, 1, "cool2");
  }
  p.rect(x + 48, gy + 29, 32, 17, J + 1)
    .rect(x + 48, gy + 28, 32, 2, "cloth0")
    .rect(x + 48, gy + 44, 32, 2, J + 2)
    .dither(x + 50, gy + 32, 28, 10, J + 0, 0.25);
  p.rect(x + 50, gy + 21, 9, 7, "met1")
    .box(x + 50, gy + 21, 9, 7, "met3")
    .rect(x + 52, gy + 23, 5, 2, "must1");
}

/** The glass front with its posters, and the bins outside. */
function storeFront(p: Pic, x: number, gy: number, b: number): void {
  const w = 116;
  const gh = 46;
  for (const c of [3, 26, 47, 80, 81, 109])
    p.rect(x + c, gy, 1, gh, "met1").rect(x + c + 1, gy, 1, gh, "met3");
  p.rect(x + 3, gy, w - 8, 1, "met3");
  p.line(x + 30, gy + 20, x + 44, gy + 4, "cool0");
  p.line(x + 86, gy + 24, x + 104, gy + 4, "cool0");
  p.line(x + 88, gy + 26, x + 106, gy + 6, "cool0");
  p.rect(x + 6, gy + 32, 18, 12, "must1")
    .box(x + 6, gy + 32, 18, 12, "must3")
    .rect(x + 9, gy + 35, 12, 1, "red1")
    .rect(x + 9, gy + 38, 9, 1, "ink1")
    .rect(x + 9, gy + 40, 7, 1, "ink1");
  p.rect(x + 28, gy + 34, 17, 10, "pink1")
    .box(x + 28, gy + 34, 17, 10, "pink2")
    .rect(x + 31, gy + 37, 10, 1, "cloth0")
    .rect(x + 31, gy + 40, 7, 1, "cloth0");
  p.rect(x, b - 3, w, 3, "con3").rect(x, b - 3, w, 1, "con1");

  for (let k = 0; k < 2; k++) {
    const cx = x + 86 + k * 12;
    p.rect(cx, b - 17, 11, 17, k ? "grn2" : "met2")
      .box(cx, b - 17, 11, 17, k ? "grn4" : "met4")
      .rect(cx + 1, b - 16, 9, 1, k ? "grn1" : "met1")
      .rect(cx + 2, b - 13, 7, 3, "ink0");
  }
}

// ---- street furniture ------------------------------------------------------------------

/** A drinks machine, 24 wide and 44 high. */
export function drinksMachine(p: Pic, x: number, b: number): void {
  const y = b - 44,
    R = seeded(41);
  p.rect(x, y, 24, 44, "cloth1")
    .box(x, y, 24, 44, "ink0")
    .rect(x + 1, y + 1, 1, 42, "cloth0")
    .rect(x + 21, y + 1, 2, 42, "cloth2");
  p.rect(x + 3, y + 3, 18, 21, "cool0").box(x + 2, y + 2, 20, 23, "met3");
  const g = ["must1", "pink1", "grn2", "nav0", "red1", "rust0", "wat1"];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const n = g[(R() * 7) | 0];
      p.rect(x + 4 + c * 4, y + 4 + r * 7, 3, 4, n)
        .dot(x + 4 + c * 4, y + 5 + r * 7, "cloth0")
        .rect(x + 4 + c * 4, y + 4 + r * 7, 3, 1, "met2");
      p.dot(x + 5 + c * 4, y + 9 + r * 7, r === 2 ? "redl" : "wat2");
    }
    p.rect(x + 3, y + 8 + r * 7, 18, 1, "cool2");
  }
  p.rect(x + 3, y + 27, 11, 5, "redl").rect(x + 4, y + 29, 8, 1, "sgn0");
  p.rect(x + 17, y + 27, 3, 6, "met2").rect(x + 18, y + 28, 1, 2, "ink0");
  p.rect(x + 4, y + 35, 15, 5, "ink1")
    .rect(x + 5, y + 36, 13, 2, "ink0")
    .rect(x + 4, y + 39, 15, 1, "met1");
  p.rect(x + 2, b - 1, 20, 1, "ink0");
  p.pool(x + 12, y + 16, 34, 32, 1.5);
  p.pool(x + 12, b + 4, 36, 14, 1.5);
}

/** A street lamp; its light falls to the left of the post. */
export function streetLamp(p: Pic, x: number, b: number): void {
  const y = b - 98;
  p.rect(x, y, 3, 98, "met3")
    .rect(x, y, 1, 98, "met2")
    .rect(x - 1, b - 8, 5, 8, "met4");
  p.rect(x - 12, y + 1, 13, 2, "met3").rect(x - 12, y + 1, 13, 1, "met1");
  p.rect(x - 19, y + 1, 12, 3, "pay3")
    .rect(x - 17, y, 8, 1, "pay2")
    .rect(x - 20, y + 4, 14, 1, "pay2")
    .rect(x - 17, y + 5, 8, 2, "lamp0")
    .rect(x - 16, y + 7, 6, 1, "lamp1");
  p.cone(x - 13, y + 6, b + 16, 7, 40, 1.15);
  p.pool(x - 13, b + 8, 48, 18, 1.3);
}

/** A power pole with its transformer. */
export function powerPole(p: Pic, x: number, b: number): void {
  const top = 6;
  p.rect(x, top, 5, b - top, "con2")
    .rect(x, top, 1, b - top, "con1")
    .rect(x + 3, top, 2, b - top, "con3");
  for (const v of [top + 5, top + 14])
    p.rect(x - 9, v, 23, 2, "wood3")
      .rect(x - 9, v, 23, 1, "wood2")
      .rect(x - 8, v - 3, 2, 3, "cloth1")
      .rect(x + 1, v - 3, 2, 3, "cloth1")
      .rect(x + 11, v - 3, 2, 3, "cloth1");
  p.rect(x + 5, top + 20, 9, 14, "met2")
    .rect(x + 5, top + 20, 2, 14, "met1")
    .rect(x + 5, top + 19, 9, 1, "met0")
    .rect(x + 12, top + 21, 2, 13, "met3");
  for (let v = top + 40; v < b - 34; v += 7)
    p.rect(x - 2, v, 2, 1, "met3").rect(x + 5, v + 3, 2, 1, "met3");
  for (let v = b - 30; v < b - 8; v++)
    for (let c = 0; c < 5; c++) p.dot(x + c, v, ((c + v) >> 2) & 1 ? "must1" : "ink1");
}

/** A plant in a pot; n is how high it grows. */
export function plantPot(p: Pic, x: number, b: number, n = 9): void {
  p.rect(x + 1, b - 8, 10, 8, "rust1")
    .rect(x, b - 9, 12, 2, "rust0")
    .rect(x + 9, b - 7, 2, 7, "wood4");
  const R = seeded(x + 5);
  for (let k = 0; k < 26; k++) {
    const a = (R() * 14 - 1) | 0,
      v = (R() * n) | 0;
    p.rect(x + a, b - 11 - v, 2, 2, "grn" + (1 + ((R() * 3) | 0)));
  }
}

/** Pavement, kerb and road along the whole wide street. */
export function pavementAndRoad(p: Pic, b: number, W: number): void {
  const TH = BLOCK_HEIGHT;
  const R = seeded(9);
  p.rect(0, b, W, 14, "con1");
  for (let c = 0; c < W; c += 12) p.rect(c, b, 1, 14, "con2");
  p.rect(0, b + 6, W, 1, "con2").rect(0, b, W, 1, "con3");
  p.dither(0, b, W, 14, "con2", 0.1);
  p.rect(0, b + 14, W, 1, "con0")
    .rect(0, b + 15, W, 3, "con3")
    .rect(0, b + 18, W, 1, "con4");
  p.rect(0, b + 19, W, TH - b - 19, "asp1");
  p.dither(0, b + 19, W, 5, "asp2", 0.5);
  p.dither(0, b + 24, W, TH, "asp2", (u, v) => 0.16 + v * 0.3);
  for (let k = 0; k < 420; k++)
    p.dot((R() * W) | 0, b + 20 + ((R() * 90) | 0), R() < 0.5 ? "asp0" : "asp3");

  p.rect(0, b + 24, W, 3, "cloth1");
  for (let k = 0; k < 160; k++)
    p.rect((R() * W) | 0, b + 24 + ((R() * 3) | 0), 1 + ((R() * 3) | 0), 1, "asp1");

  for (let c = 30; c < W; c += 120) {
    for (let k = 0; k < 9; k++) p.rect(c + k * 2, b + 15, 1, 3, "ink1");
  }
  for (const [x, y] of [
    [250, b + 42],
    [90, b + 40],
    [420, b + 44],
  ])
    manholeCover(p, x, y);
  for (let c = 0; c < W; c += 34) p.rect(c, b + 62, 18, 3, "cloth2");
}

function manholeCover(p: Pic, x: number, y: number): void {
  const rows = [
    [5, 14],
    [2, 20],
    [1, 22],
    [0, 24],
    [0, 24],
    [1, 22],
    [2, 20],
    [5, 14],
  ];
  rows.forEach(([a, n], k) => {
    p.rect(x + a, y + k, n, 1, "asp3");
    for (let c = 0; c < n; c++) {
      if (((c + a + k) >> 1) & 1 && k > 0 && k < 7) p.dot(x + a + c, y + k, "con4");
    }
  });
}

// ---- behind the street ----------------------------------------------------------------------

/** Hills, sleeping houses and a bathhouse chimney: 460 × 120, repeats sideways. */
export function farTownPic(): Pic {
  const p = new Pic(460, 120);
  farHills(p);
  farHouses(p);
  p.rect(150, 26, 7, 94, "far1")
    .rect(155, 26, 2, 94, "far2")
    .rect(149, 26, 9, 2, "far3")
    .rect(150, 40, 7, 1, "far3")
    .rect(150, 58, 7, 1, "far3");
  p.rect(330, 58, 14, 12, "far1")
    .box(330, 58, 14, 12, "far3")
    .rect(332, 70, 1, 14, "far3")
    .rect(341, 70, 1, 14, "far3")
    .line(332, 82, 341, 70, "far3");
  return p;
}

/** Every wave fits a whole number of times into the picture, so its two ends meet. */
function farHills(p: Pic): void {
  const W = p.w;
  const wave = (x: number, times: number, from = 0) =>
    Math.sin((x / W) * times * 2 * Math.PI + from);
  for (let x = 0; x < W; x++) {
    const h = 34 + wave(x, 1, 2.6) * 6 + wave(x, 2) * 9 + wave(x, 4, 1) * 5 + wave(x, 10) * 1.2,
      g = 58 + wave(x, 1, 2) * 9 + wave(x, 6) * 2;
    p.rect(x, h | 0, 1, 120, "hill0");
    p.rect(x, (h + 1) | 0, 1, 3, "hill0");
    p.rect(x, g | 0, 1, 120, "hill1");
  }
  p.dither(0, 44, W, 30, "hill1", (u, v) => v * 0.9 - 0.2);
  p.dither(0, 66, W, 54, "hill2", (u, v) => v);
}

/** The last house ends where the first one begins, so that none is cut at the edge. */
function farHouses(p: Pic): void {
  const W = p.w;
  const R = seeded(23);
  for (let x = 0; x < W;) {
    let w = 22 + ((R() * 18) | 0);
    const gap = 1 + ((R() * 4) | 0);
    if (W - x - w - gap < 26) w = Math.min(44, W - x - 1);
    farHouse(p, x, w, R);
    x += w + gap;
  }
}

function farHouse(p: Pic, x: number, w: number, R: () => number): void {
  const W = p.w;
  const h = 18 + ((R() * 20) | 0),
    y = 112 - h;
  p.rect(x, y, w, 120 - y, "far1").rect(x + w - 4, y, 4, 120, "far2");
  for (let k = 0; k < 6; k++) {
    const ink = k === 5 ? "far1" : "far3";
    // the eaves hang over; at the edge they come in again on the other side
    for (const from of [x - W, x, x + W]) p.rect(from - 2 + k, y - k, w + 4 - k * 2, 1, ink);
  }
  if (R() < 0.75) {
    const a = x + 4 + ((R() * (w - 14)) | 0),
      v = y + 5 + ((R() * 6) | 0);
    p.rect(a, v, 7, 6, R() < 0.55 ? "farw" : "far3").rect(a + 3, v, 1, 6, "far2");
  }
  if (R() < 0.5) p.rect(x + w - 8, y + 14, 5, 5, R() < 0.5 ? "farv" : "far3");
  if (R() < 0.35) {
    p.rect(x + 6, y - 14, 1, 10, "far3")
      .rect(x + 3, y - 13, 7, 1, "far3")
      .rect(x + 4, y - 11, 5, 1, "far3");
  }
}

/** The sky with clouds and stars. horizon is where the lightest band begins. */
export function skyPic(W: number, H: number, horizon: number): Pic {
  const p = new Pic(W, H);
  for (let y = 0; y < H; y++) {
    const band = Math.min(4.999, (y / horizon) * 5);
    // one band turns into the next only in its lower half
    const shade = (band | 0) + Math.max(0, (band % 1) - 0.55) / 0.45;
    for (let x = 0; x < W; x++) p.dot(x, y, "sky" + ditherStep(shade, x, y));
  }
  const random = seeded(5);
  for (let k = 0; k < W / 5; k++) {
    const x = (random() * W) | 0;
    const y = (random() * horizon * 0.72) | 0;
    p.dot(x, y, random() < 0.4 ? "star0" : "star1");
  }
  for (let x = 28; x < W + 20; x += 118) cloud(p, x, horizon * (0.5 + 0.22 * Math.sin(x)), 0.9);
  return p;
}

/** A cloud of six balls with a flat underside. */
function cloud(p: Pic, cx: number, cy: number, s: number): void {
  const balls = [
    [0, 0, 9],
    [-11, 3, 7],
    [11, 3, 8],
    [-20, 6, 4],
    [21, 6, 5],
    [4, -5, 6],
  ];
  for (const [dx, dy, r] of balls) {
    const q = r * s;
    for (let y = -q; y <= q; y++) {
      for (let x = -q * 1.3; x <= q * 1.3; x++) {
        const inside = (x / 1.3) ** 2 + y * y <= q * q && cy + dy * s + y < cy + 7 * s;
        if (!inside) continue;
        const l = y / q;
        p.dot(cx + dx * s + x, cy + dy * s + y, l < -0.15 ? "cl0" : l < 0.4 ? "cl1" : "cl2");
      }
    }
  }
}

/** The moon of the light switch, 17 × 17. */
export const moonPic = /* @__PURE__ */ once(() => {
  const p = new Pic(17, 17);
  for (let y = 0; y < 17; y++)
    for (let x = 0; x < 17; x++)
      if (Math.hypot(x - 8, y - 8) < 8.2)
        p.dot(x, y, Math.hypot(x - 5, y - 6) > 8 ? "lamp1" : "lamp0");
  for (const [a, b] of [
    [6, 5],
    [7, 5],
    [6, 6],
    [10, 9],
    [11, 9],
    [10, 10],
    [5, 11],
  ])
    p.dot(a, b, "lamp1");
  return p;
});

/** The sun of the light switch, 17 × 17. */
export const sunPic = /* @__PURE__ */ once(() => {
  const p = new Pic(17, 17);
  for (let y = 0; y < 17; y++)
    for (let x = 0; x < 17; x++) {
      const d = Math.hypot(x - 8, y - 8);
      if (d < 6.2)
        p.dot(
          x,
          y,
          Math.hypot(x - 6, y - 6) > 6.4
            ? "must1"
            : Math.hypot(x - 5, y - 5) < 3
              ? "lamp0"
              : "must0",
        );
    }
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    p.dot(Math.round(8 + Math.cos(a) * 8), Math.round(8 + Math.sin(a) * 8), "must1");
    p.dot(Math.round(8 + Math.cos(a) * 7.4), Math.round(8 + Math.sin(a) * 7.4), "must1");
  }
  return p;
});
