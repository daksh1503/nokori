/**
 * The street the student stands in. Phones see a small square (squarePic); wide
 * screens see the whole block (blockPic). The things that can be used: the
 * telephone box, the notice board, the town map and the student's own door.
 */
import type { StreetColors } from "./model";
import { Pic, jobRamp, seeded } from "./px";
import {
  BLOCK_GROUND,
  BLOCK_HEIGHT,
  BLOCK_WIDTH,
  apartment,
  convenienceStore,
  corrugated,
  drinksMachine,
  noodleShop,
  pavementAndRoad,
  planks,
  plantPot,
  powerPole,
  roofTiles,
  streetLamp,
  windowPane,
} from "./town";

/** What is true in the street just now; what is left out is not so, or not known. */
export type StreetState = StreetColors & {
  /** There is time left today: the noodle shop is open. */
  isOpen?: boolean;
  /** Days ahead are over a limit: pink on the town map. */
  isOver?: boolean;
};

/** The colour of the convenience store when the student has no such job. */
export const DEFAULT_KONBINI = "#0F766E";

/** The telephone box: glass, a green telephone, light of its own. */
export function telephoneBox(p: Pic, x: number, b: number, h = 52): void {
  const w = 30;
  const y = b - h;
  p.rect(x, y, w, h, "cool2");
  p.dither(x, y + 6, w, h - 8, "cool1", (u, v) => 1.1 - v);
  p.dither(
    x + 2,
    y + 8,
    w - 4,
    h - 26,
    "cool0",
    (u, v) => 0.95 - v * 0.8 - Math.abs(u - 0.5) * 0.5,
  );
  p.rect(x - 2, y - 2, w + 4, 9, "ink0")
    .rect(x - 1, y - 1, w + 2, 7, "pay2")
    .rect(x - 1, y - 1, w + 2, 1, "pay0")
    .rect(x - 1, y + 5, w + 2, 1, "pay3")
    .rect(x + 5, y + 1, 20, 4, "sgn0");
  p.rect(x + 8, y + 2, 14, 1, "pay3");

  greenTelephone(p, x, b - 17);
  for (const c of [0, w - 1]) p.rect(x + c, y + 7, 1, h - 7, "met4");
  p.rect(x + 1, y + 7, 1, h - 7, "met0").rect(x + w - 2, y + 7, 1, h - 7, "met2");
  p.rect(x + 1, b - 9, w - 2, 1, "met2")
    .rect(x, b - 3, w, 3, "met3")
    .rect(x, b - 3, w, 1, "met1");
  p.rect(x + w - 5, y + 20, 2, 9, "met4");
  p.line(x + 20, y + 14, x + 26, y + 8, "cool0").line(x + 3, y + 26, x + 10, y + 19, "cool0");
  p.pool(x + 15, b - 14, 36, 32, 1.6);
  p.pool(x + 15, b + 4, 38, 14, 1.4);
}

/** The shelf (at height s), the telephone on it and the directories below. */
function greenTelephone(p: Pic, x: number, s: number): void {
  p.rect(x + 5, s, 20, 3, "met2")
    .rect(x + 5, s, 20, 1, "met0")
    .rect(x + 5, s + 2, 20, 1, "met3");

  const t = s - 19;
  p.rect(x + 7, t, 16, 19, "ink0")
    .rect(x + 8, t + 1, 14, 18, "pay1")
    .rect(x + 8, t + 1, 14, 1, "pay0")
    .rect(x + 8, t + 2, 1, 16, "pay0")
    .rect(x + 21, t + 2, 1, 17, "pay3")
    .rect(x + 8, t + 17, 14, 2, "pay2");
  p.rect(x + 9, t + 3, 4, 3, "ink1")
    .rect(x + 9, t + 13, 4, 3, "ink1")
    .rect(x + 9, t + 6, 3, 7, "ink0")
    .rect(x + 9, t + 6, 1, 7, "met3");
  p.rect(x + 14, t + 3, 7, 4, "sgn1").rect(x + 15, t + 4, 5, 1, "pay3");
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++) p.rect(x + 15 + c * 2, t + 9 + r * 2, 1, 1, "cloth0");
  p.rect(x + 14, t + 17, 6, 1, "ink0");
  for (let k = 0; k < 7; k++) p.dot(x + 8 - (k % 2), t + 15 + k, "ink1");
  p.rect(x + 8, s + 5, 9, 6, "must1")
    .rect(x + 8, s + 5, 9, 1, "must0")
    .rect(x + 10, s + 8, 5, 1, "must3")
    .rect(x + 18, s + 6, 5, 5, "pay2")
    .rect(x + 18, s + 6, 5, 1, "pay0");
}

/** Dots beside the open telephone box for its door. */
export const BOOTH_DOOR = 6;

/**
 * The front of the telephone box with its door folding away to the left. step 1:
 * half way, 2: open. Its left edge is BOOTH_DOOR dots left of the box.
 */
export function openBooth(h: number, step: 1 | 2): Pic {
  const w = 30;
  const x = BOOTH_DOOR;
  const p = new Pic(x + w, h + 3);
  p.rect(x, 7, w, h - 7, "cool0").dither(x, 7, w, h - 7, "cool1", (_, v) => v * 0.5);
  greenTelephone(p, x, h - 17);
  p.rect(x + 2, 8, w - 4, 1, "lamp0");
  p.rect(x, h - 4, w, 4, "met2").rect(x, h - 4, w, 1, "met1");
  p.rect(x + w - 1, 7, 1, h - 7, "met4").rect(x + w - 2, 7, 1, h - 7, "met2");
  // the two halves of the folding door, their free edge nearer to us
  const leaf = step === 1 ? 13 : 5;
  const left = step === 1 ? x - 1 : x - 4;
  for (let a = 0; a < leaf * 2; a++) {
    const low = Math.round((a < leaf ? leaf - a : a - leaf) / (step === 1 ? 6 : 2));
    const edge = a % leaf === 0 || a === leaf * 2 - 1;
    const column = left + (step === 1 ? a : a >> 1);
    if (step === 2 && a % 2) continue;
    p.rect(column, 8, 1, h - 9 + low, edge ? "met4" : a % leaf === 1 ? "met0" : "cool2");
    if (!edge) p.rect(column, h - 5 + low, 1, 3, "met3");
  }
  return p;
}

/** Places for four slips on the board: x, y, width, height. Pinned by hand, so none is straight. */
const SLIPS = [
  [5, 9, 7, 8],
  [14, 10, 7, 8],
  [23, 8, 8, 9],
  [12, 19, 9, 5],
] as const;

/** The notice board: one slip for each colour, the first four; bare cork without any. */
export function noticeBoard(p: Pic, x: number, b: number, colors: readonly string[], h = 34): void {
  const w = 36;
  const y = b - h;
  for (const c of [3, w - 6])
    p.rect(x + c, y + 6, 3, h - 6, "wood3")
      .rect(x + c, y + 6, 1, h - 6, "wood2")
      .rect(x + c + 2, y + 6, 1, h - 6, "wood5")
      .rect(x + c - 1, b - 2, 5, 2, "con3");
  p.rect(x, y + 5, w, 22, "ink0")
    .rect(x + 1, y + 6, w - 2, 20, "wood2")
    .rect(x + 1, y + 6, w - 2, 1, "wood1")
    .rect(x + 3, y + 8, w - 6, 16, "wood1");
  p.dither(x + 3, y + 8, w - 6, 16, "ceder2", 0.35);

  for (const [k, [a, c, W, H]] of SLIPS.slice(0, colors.length).entries()) {
    p.rect(x + a + 1, y + c + 1, W, H, "wood3")
      .rect(x + a, y + c, W, H, "cloth0")
      .rect(x + a, y + c + H - 1, W, 1, "cloth1");
    p.rect(x + a, y + c, W, 2, jobRamp(colors[k]) + 1);
    for (let r = 3; r < H - 1; r += 2)
      p.rect(x + a + 1, y + c + r, W - 2 - (r % 4 ? 0 : 2), 1, "met2");
    p.dot(x + a + (W >> 1), y + c - 1, "red1");
  }

  roofTiles(p, x - 3, y, w + 6, 6, { slope: 0.5 });
  p.rect(x - 3, y + 6, w + 6, 1, "tile4");
  p.shade(x + 1, y + 7, w - 2, 3, 0.5);
  p.rect(x + 10, y + 7, 16, 1, "lamp0");
  p.pool(x + 18, y + 16, 28, 20, 1.7);
}

/** The town map on its two legs: a road that winds. isOver: seven days of it are pink. */
export function mapStand(p: Pic, x: number, b: number, isOver = false, h = 34): void {
  const w = 36;
  const y = b - h;
  for (const c of [4, w - 7])
    p.rect(x + c, y + 4, 3, h - 4, "met2")
      .rect(x + c, y + 4, 1, h - 4, "met0")
      .rect(x + c + 2, y + 4, 1, h - 4, "met4")
      .rect(x + c - 1, b - 2, 5, 2, "con3");
  p.rect(x, y + 1, w, 26, "ink0")
    .rect(x + 1, y + 2, w - 2, 24, "enam1")
    .rect(x + 1, y + 2, w - 2, 1, "enam0")
    .rect(x + 3, y + 4, w - 6, 20, "grn1");
  p.dither(x + 3, y + 4, w - 6, 20, "grn0", 0.4);
  p.dither(x + 3, y + 14, w - 6, 10, "grn2", 0.25);

  p.rect(x + 3, y + 7, 27, 3, "cloth1")
    .rect(x + 6, y + 13, 24, 3, "cloth1")
    .rect(x + 6, y + 19, 27, 3, "cloth1");
  p.rect(x + 28, y + 7, 3, 9, "cloth1").rect(x + 5, y + 13, 3, 9, "cloth1");
  if (isOver) p.rect(x + 12, y + 13, 16, 3, "fut1").rect(x + 12, y + 15, 16, 1, "fut2");
  for (const [a, c, n] of [
    [7, 4, "wat1"],
    [16, 4, "nav0"],
    [23, 4, "wat1"],
    [11, 10, "must1"],
    [22, 10, "nav0"],
    [12, 17, "must1"],
    [24, 17, "wat1"],
  ] as const)
    p.rect(x + a, y + c, 4, 3, n).rect(x + a, y + c, 4, 1, "cloth0");
  p.rect(x + 8, y + 18, 1, 3, "red1").rect(x + 7, y + 17, 3, 2, "red0");
  p.rect(x + 10, y, 16, 1, "lamp0");
  p.pool(x + 18, y + 12, 28, 20, 1.7);
}

/** The student's door. */
function flatDoor(p: Pic, x: number, y: number, h = 28): void {
  p.rect(x - 1, y - 1, 18, h + 1, "wood5")
    .rect(x, y, 16, h, "rust1")
    .rect(x, y, 2, h, "rust0")
    .rect(x + 2, y, 1, h, "rust0")
    .rect(x + 14, y + 1, 2, h - 1, "wood4");
  p.rect(x + 4, y + 3, 8, 8, "win1")
    .box(x + 3, y + 2, 10, 10, "wood4")
    .rect(x + 8, y + 3, 1, 8, "wood4");
  p.rect(x + 4, y + 3, 3, 3, "win0");
  p.rect(x + 12, y + 15, 2, 3, "met0")
    .rect(x + 4, y + 18, 7, 2, "wood5")
    .rect(x + 4, y + 18, 7, 1, "met2");
  p.rect(x + 5, y + 14, 5, 2, "sgn1");
  p.pool(x + 8, y + 10, 26, 24, 1.25);
  p.rect(x + 17, y + 4, 3, 4, "lamp0").rect(x + 17, y + 3, 3, 1, "met3");
}

// ---- the square on a phone ------------------------------------------------------------

/** Heights in the square: the shop's floor, where things stand, where the student walks, its end. */
export const SQUARE_FLOOR = 78;
export const SQUARE_THINGS = 104;
export const SQUARE_WALK = 111;
export const SQUARE_HEIGHT = 122;
export const SQUARE_BOOTH = { x: 5, height: 48 };
const SB = SQUARE_FLOOR;
const TB = SQUARE_THINGS;
const LH = SQUARE_HEIGHT;

/** Everything in the square is measured from here: the left edge of its middle 130 dots. */
export const squareLeft = (width: number): number => ((width - 130) / 2) | 0;

/**
 * The little square, 122 dots high. hasSign: the board over the curtain that says
 * open or closed for now; leave it out where words would cover it.
 */
export function squarePic(width: number, state: StreetState, hasSign = true): Pic {
  const p = new Pic(width, LH);
  const cx = squareLeft(width);
  const sx = cx + 46;
  squarePaving(p, cx);
  squareFlats(p, cx);
  squareUnderFlats(p, cx);
  squareShopUpstairs(p, sx);
  squareShopFront(p, sx);
  if (hasSign) squareSign(p, sx + 24, 14, state.isOpen);
  if (cx > 14) {
    streetLamp(p, sx + 106, SB + 18);
    drinksMachine(p, sx + 100, SB + 14);
  }
  p.pool(sx + 44, 62, 60, 30, 1.45).pool(sx + 44, SB + 10, 66, 26, 1.5);
  p.pool(sx + 42, 25, 34, 16, 0.6).pool(cx + 65, LH - 6, 90, 20, 0.7);
  telephoneBox(p, cx + SQUARE_BOOTH.x, TB, SQUARE_BOOTH.height);
  noticeBoard(p, cx + 47, TB, state.slips);
  mapStand(p, cx + 91, TB, state.isOver);
  p.shade(cx + 35, TB - 1, 5, 4, 0.3)
    .shade(cx + 83, TB - 1, 5, 4, 0.3)
    .shade(cx + 127, TB - 1, 4, 4, 0.3);
  p.shade(cx + 5, TB, 32, 2, 0.4)
    .shade(cx + 47, TB, 36, 1, 0.5)
    .shade(cx + 91, TB, 36, 1, 0.5);
  return p;
}

/** Paving that gets larger towards us, and one step up to the shop. */
function squarePaving(p: Pic, cx: number): void {
  const W = p.w;
  const R = seeded(9);
  p.rect(0, SB, W, LH - SB, "con1");
  for (let r = 0; r < 6; r++) {
    const y = SB + 5 + Math.round(r * r * 0.9 + r * 4);
    p.rect(0, y, W, 1, "con2");
    const st = 13 + r * 2;
    for (let c = (r * 7) % st; c < W; c += st)
      p.rect(c, y - Math.round(4 + r * 1.6), 1, Math.round(4 + r * 1.6), "con2");
  }
  p.dither(0, SB, W, LH - SB, "con2", (u, v) => 0.1 + v * 0.12);
  for (let k = 0; k < W; k++)
    p.dot((R() * W) | 0, SB + 4 + ((R() * 38) | 0), R() < 0.5 ? "con0" : "con3");
  p.rect(cx + 40, SB, W - cx - 40, 4, "con0")
    .rect(cx + 40, SB + 3, W - cx - 40, 1, "con3")
    .rect(cx + 40, SB + 4, W - cx - 40, 1, "con4");
}

/** Left: the flats, with the student's door upstairs on an open gallery. */
function squareFlats(p: Pic, cx: number): void {
  const ax = -4,
    aw = cx + 46;
  corrugated(p, ax, 8, aw, SB - 8 + 16);
  roofTiles(p, ax - 4, 0, aw + 7, 10, { slope: 0 });
  p.rect(ax - 4, 10, aw + 7, 2, "wood5");
  p.shade(ax, 12, aw, 4, 0.3);
  for (let k = cx - 34; k > -40; k -= 40) {
    windowPane(p, k, 15, 26, 20, ((k / 40) | 0) % 2 === 0, "met1");
    p.rect(k + 12, 15, 2, 20, "met1");
  }
  flatDoor(p, cx + 3, 14, 27);
  p.rect(ax, 41, aw + 1, 3, "con2")
    .rect(ax, 41, aw + 1, 1, "con0")
    .rect(ax, 44, aw + 1, 2, "con4");
  for (let c = ax; c < cx + 1; c += 3) p.rect(c, 31, 1, 10, "met2");
  for (let c = cx + 21; c < cx + 42; c += 3) p.rect(c, 31, 1, 10, "met2");
  p.rect(ax, 30, cx + 5, 1, "met0").rect(cx + 20, 30, 22, 1, "met0");
  p.shade(ax, 46, aw, 6, 0.2);
}

/** Letter boxes, a gas meter, a pipe; on wider phones one more door. */
function squareUnderFlats(p: Pic, cx: number): void {
  const ax = -4;
  const aw = cx + 46;
  p.rect(cx + 33, 52, 7, 9, "met1")
    .box(cx + 33, 52, 7, 9, "met3")
    .rect(cx + 35, 54, 3, 2, "met4")
    .rect(cx + 36, 61, 1, 20, "met3");
  p.rect(cx + 41, 12, 2, SB, "con2").rect(cx + 41, 12, 1, SB, "con0");
  p.dither(ax, SB + 4, aw, 12, "cor3", (u, v) => v * 0.7);
  p.rect(ax, SB + 14, aw, 2, "con3");
  if (cx > 20) {
    p.rect(cx - 24, 56, 18, SB - 42, "wood3")
      .box(cx - 25, 55, 20, SB - 40, "wood5")
      .rect(cx - 23, 57, 3, SB - 44, "rust0");
    p.rect(cx - 11, 72, 2, 3, "met1");
    plantPot(p, cx - 40, SB + 15, 12);
  }
}

function squareShopUpstairs(p: Pic, sx: number): void {
  const sw = 92;
  p.rect(sx, 12, sw, 22, "pla1");
  p.dither(sx, 12, sw, 22, "pla2", (u, v) => v * 0.8 - 0.2);
  for (const c of [0, 24, 58, sw - 3])
    p.rect(sx + c, 12, 3, 22, "wood4").rect(sx + c, 12, 1, 22, "wood3");
  roofTiles(p, sx - 3, 0, sw + 8, 12, { slope: 0.5 });
  p.rect(sx + 5, -1, sw - 8, 1, "tile0");
  p.rect(sx - 3, 12, sw + 8, 2, "wood5");
  p.shade(sx, 14, sw, 4, 0.3);
  windowPane(p, sx + 27, 17, 31, 16, true, "wood3");
  for (const c of [34, 42, 50]) p.rect(sx + c, 17, 1, 16, "wood3");
  p.rect(sx + 27, 24, 31, 1, "wood3");
  p.rect(sx + 7, 22, 12, 10, "con1")
    .box(sx + 7, 22, 12, 10, "con3")
    .rect(sx + 11, 25, 4, 4, "con4");
}

function squareShopFront(p: Pic, sx: number): void {
  const sw = 92;
  roofTiles(p, sx - 5, 34, sw + 10, 10, { slope: 0.4 });
  p.rect(sx - 5, 44, sw + 10, 1, "tile4").rect(sx - 5, 45, sw + 10, 2, "wood5");
  planks(p, sx, 47, sw, SB - 47, 2, 4);
  const gx = sx + 4,
    gw = 80,
    gy = 48;
  p.rect(gx, gy, gw, SB - gy, "win1");
  p.dither(gx, gy, gw, SB - gy, "win0", (u, v) => 1.1 - v);
  p.dither(gx, gy + 12, gw, SB - gy - 12, "win2", (u, v) => v * 0.6);
  for (const [a, h] of [
    [10, 14],
    [33, 12],
    [58, 15],
  ])
    p.rect(gx + a + 2, SB - h - 6, 6, 6, "win3")
      .rect(gx + a + 1, SB - h - 5, 8, 4, "win3")
      .rect(gx + a, SB - h + 1, 10, h - 1, "win3");
  for (const c of [0, 20, 39, 40, 60, gw - 1]) p.rect(gx + c, gy, 1, SB - gy, "wood4");
  for (const c of [10, 30, 50, 70]) p.rect(gx + c, gy, 1, SB - gy, "wood3");
  p.rect(gx, SB - 2, gw, 2, "wood4");
  p.shade(sx, 47, sw, 5, 0.3);
}

/** "Open for business" with its lamp on, or "closed for now" with the lamp out. */
function squareSign(p: Pic, x: number, y: number, isOpen = false): void {
  p.rect(x, y, 54, 20, "met4");
  if (!isOpen) {
    p.rect(x + 1, y + 1, 52, 18, "cloth2").rect(x + 1, y + 1, 52, 1, "cloth1");
    p.sign("準備中", x + 3, y + 2, "ink0");
    return;
  }
  p.rect(x + 1, y + 1, 52, 18, "sgn0");
  p.dither(x + 1, y + 1, 52, 18, "sgn1", (u) => Math.abs(u - 0.5) * 1.1 - 0.25);
  p.sign("営業中", x + 3, y + 2, "redl");
  p.pool(x + 27, y + 10, 36, 20, 0.8);
}

/** The bench in front of us: old planks, lit from above. */
export function benchPic(W: number, H: number): Pic {
  const p = new Pic(W, H);
  const R = seeded(21);
  p.rect(0, 0, W, H, "wood2");
  for (let y = 0, h = 7; y < H; y += h, h += 2) benchPlank(p, y, h, R);
  p.lamp.fill(0.75);
  return p.pool(W / 2, 14, W * 0.65, 60, 1.1);
}

function benchPlank(p: Pic, y: number, h: number, R: () => number): void {
  const W = p.w;
  for (let b = 0; b < h; b++)
    p.rect(
      0,
      y + b,
      W,
      1,
      b === 0 ? "wood0" : b === 1 ? "wood1" : b >= h - 1 ? "wood5" : b >= h - 2 ? "wood3" : "wood2",
    );
  p.dither(0, y + 2, W, h - 4, "wood1", (u, v) => 0.4 - v * 0.5);
  for (let n = 0; n < W / 4; n++) {
    const x = (R() * W) | 0,
      w = 5 + ((R() * 22) | 0);
    p.rect(x, y + 2 + ((R() * Math.max(1, h - 5)) | 0), w, 1, R() < 0.35 ? "wood1" : "wood3");
  }
  const j = (R() * W) | 0;
  p.rect(j, y, 1, h, "wood5")
    .dot(j - 3, y + (h >> 1), "wood5")
    .dot(j + 3, y + (h >> 1), "wood5");
}

// ---- the whole block on wide screens ------------------------------------------------------

/** The left edges of the things in the wide street. */
export const BLOCK_PLACES = { door: 64, booth: 134, board: 188, map: 345 } as const;
export const BLOCK_BOOTH_HEIGHT = 58;

/** The whole street, 540 × 260; repeats sideways. */
export function blockPic(state: StreetState): Pic {
  const p = new Pic(BLOCK_WIDTH, BLOCK_HEIGHT);
  const b = BLOCK_GROUND;
  pavementAndRoad(p, b, BLOCK_WIDTH);
  apartment(p, 6, b);
  powerPole(p, 120, b);
  plantPot(p, 112, b);
  noodleShop(p, 238, b, state.isOpen);
  streetLamp(p, 398, b + 2);
  convenienceStore(p, 414, b, state.konbini ?? DEFAULT_KONBINI);
  telephoneBox(p, BLOCK_PLACES.booth, b + 3, BLOCK_BOOTH_HEIGHT);
  noticeBoard(p, BLOCK_PLACES.board, b + 3, state.slips, 42);
  mapStand(p, BLOCK_PLACES.map, b + 3, state.isOver, 42);
  // the sun's shadows fall to the right of tall things
  const shadows = [
    [106, 14, 5],
    [164, 8, 6],
    [226, 6, 5],
    [381, 6, 5],
    [125, 9, 8],
  ];
  for (const [x, w, h] of shadows) p.shade(x, b, w, h, 0.2);
  p.shade(0, b, BLOCK_WIDTH, 2, 0.4);
  // from this pole to the one of the next block, so that the wires meet at the edge
  for (const pole of [124, 124 - BLOCK_WIDTH]) {
    p.wire(pole, 10, pole + BLOCK_WIDTH, 10, 22, "ink1");
    p.wire(pole, 19, pole + BLOCK_WIDTH, 19, 24, "ink1");
  }
  return p;
}
