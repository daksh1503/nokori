/**
 * The shops. First the one of "Can I take this shift?", whose shutter is the
 * answer, and the clock beside it; then the small ones on the town map.
 */
import { drawableLetter } from "./glyphs";
import { Pic, jobInk, jobRamp, once, outline, seeded } from "./px";
import { corrugated, planks, plantPot, roofTiles, windowPane } from "./town";

/** Width of the shop, and the height of the ground it stands on. */
export const STALL_WIDTH = 90;
export const STALL_GROUND = 74;
const STW = STALL_WIDTH;

/** The shop at x with its neighbours, 116 dots high. The curtain is drawn over it (curtainFrames). */
export function stallPic(W: number, x: number): Pic {
  const p = new Pic(W, 116);
  stallRoad(p, x);
  stallNeighbours(p, x);
  stallFront(p, x);
  stallInside(p, x + 7);
  p.pool(x + 45, 50, 60, 34, 1.5).pool(x + 45, STALL_GROUND + 12, 66, 22, 1.55);
  return p;
}

function stallRoad(p: Pic, x: number): void {
  const W = p.w;
  const b = STALL_GROUND;
  const R = seeded(4);
  p.rect(0, b, W, 42, "con1");
  for (let c = x % 14; c < W; c += 14) p.rect(c, b, 1, 12, "con2");
  p.rect(0, b, W, 1, "con3")
    .rect(0, b + 6, W, 1, "con2")
    .dither(0, b, W, 12, "con2", 0.12);
  p.rect(0, b + 12, W, 1, "con0")
    .rect(0, b + 13, W, 3, "con3")
    .rect(0, b + 16, W, 1, "con4")
    .rect(0, b + 17, W, 30, "asp1");
  p.dither(0, b + 17, W, 30, "asp2", (u, v) => 0.15 + v * 0.4);
  for (let k = 0; k < W; k++)
    p.dot((R() * W) | 0, b + 18 + ((R() * 24) | 0), R() < 0.5 ? "asp0" : "asp3");
}

/** Left a wall with a poster and a pipe, right a wooden house if there is room. */
function stallNeighbours(p: Pic, x: number): void {
  const W = p.w;
  const b = STALL_GROUND;
  corrugated(p, -2, b - 44, x - 6, 44);
  p.rect(-2, b - 46, x - 4, 2, "con2").rect(-2, b - 44, x - 5, 1, "con4");
  p.dither(-2, b - 8, x - 6, 8, "cor3", (u, v) => v * 0.8);
  p.rect(4, b - 34, 12, 16, "cloth0")
    .box(4, b - 34, 12, 16, "cloth2")
    .rect(6, b - 32, 8, 6, "wat1")
    .rect(6, b - 24, 8, 1, "ink1")
    .rect(6, b - 22, 5, 1, "met2");
  p.rect(x - 12, b - 44, 2, 44, "con2").rect(x - 12, b - 44, 1, 44, "con0");
  plantPot(p, 18, b + 2, 9);
  if (x + STW + 6 < W) {
    planks(p, x + STW + 5, b - 40, W - x - STW, 40, 2, 5);
    roofTiles(p, x + STW + 4, b - 46, W - x - STW, 7, {});
    if (W - x - STW > 50) {
      windowPane(p, x + STW + 16, b - 32, 26, 18, true, "wood3");
      p.pool(x + STW + 29, b - 20, 26, 20, 0.8);
    }
  }
}

function stallFront(p: Pic, x: number): void {
  const b = STALL_GROUND;
  p.rect(x, 12, STW, b - 12, "pla1");
  roofTiles(p, x - 5, 2, STW + 10, 13, { slope: 0.5 });
  p.rect(x + 4, 0, STW - 8, 2, "tile1").rect(x + 4, 0, STW - 8, 1, "tile0");
  p.rect(x - 5, 15, STW + 10, 1, "tile4").rect(x - 5, 16, STW + 10, 2, "wood5");
  planks(p, x, 18, STW, b - 18, 2, 4);
  p.shade(x, 18, STW, 5, 0.3);
}

/** A shelf with bowls, three paper menus, tiles and a steaming pot. */
function stallInside(p: Pic, ix: number): void {
  const iw = STW - 14;
  const iy = 24;
  const ih = STALL_GROUND - 30;
  p.rect(ix - 2, iy - 2, iw + 4, ih + 3, "wood5");
  p.rect(ix, iy, iw, ih, "win1");
  p.dither(ix, iy, iw, ih, "win0", (u, v) => 1 - v * 0.9 - Math.abs(u - 0.5) * 0.4);
  for (let c = 0; c < iw; c += 6) p.rect(ix + c, iy + 14, 1, ih - 14, "win2");
  for (let r = 14; r < ih; r += 5) p.rect(ix, iy + r, iw, 1, "win2");
  p.rect(ix, iy + 11, iw, 2, "wood3");
  for (const [a, c] of [
    [4, "cloth0"],
    [10, "cloth0"],
    [18, "red0"],
    [24, "nav0"],
    [50, "cloth0"],
    [56, "cloth1"],
    [63, "must1"],
    [69, "grn2"],
  ] as const)
    p.rect(ix + a, iy + 7, 5, 4, c).rect(ix + a + 1, iy + 6, 3, 1, c);
  p.rect(ix + 4, iy + 1, 6, 5, "cloth0")
    .rect(ix + 13, iy + 1, 6, 5, "cloth0")
    .rect(ix + 22, iy + 1, 6, 5, "cloth0")
    .rect(ix + 5, iy + 3, 4, 1, "redl")
    .rect(ix + 14, iy + 3, 4, 1, "ink1")
    .rect(ix + 23, iy + 3, 4, 1, "ink1");
  p.rect(ix + iw - 20, iy + 22, 15, 14, "met2")
    .rect(ix + iw - 20, iy + 22, 15, 2, "met0")
    .rect(ix + iw - 8, iy + 24, 3, 12, "met3");
}

/** The counter the shopkeeper stands behind. */
export const counterPic = /* @__PURE__ */ once(() => {
  const p = new Pic(STW - 10, 12);
  p.rect(0, 0, p.w, 3, "wood0").rect(0, 0, p.w, 1, "ceder0").rect(0, 3, p.w, 9, "wood3");
  for (let c = 0; c < p.w; c += 5) p.rect(c, 3, 1, 9, "wood4").rect(c + 1, 3, 1, 9, "wood2");
  p.rect(0, 11, p.w, 1, "wood5");
  p.rect(8, 0, 1, 1, "cloth0").rect(58, 0, 1, 1, "cloth0");
  return outline(p, "ink0");
});

/** The shutter, rolled down. Show its lower part to open it. */
export const shutterPic = /* @__PURE__ */ once(() => {
  const p = new Pic(STW - 10, STALL_GROUND - 24);
  for (let y = 0; y < p.h; y++) p.rect(0, y, p.w, 1, ["met1", "met1", "met2", "met3"][y % 4]);
  p.rect(0, p.h - 4, p.w, 4, "met3")
    .rect(0, p.h - 4, p.w, 1, "met0")
    .rect(0, p.h - 1, p.w, 1, "ink0")
    .rect((p.w >> 1) - 6, p.h - 3, 12, 2, "met4");
  p.rect(0, 0, 1, p.h, "met4").rect(p.w - 1, 0, 1, p.h, "met4");
  p.dither(2, 6, 30, 30, "met0", (u, v) => 0.5 - Math.abs(u - v) * 2);
  p.rect((p.w >> 1) - 15, 11, 30, 19, "wood4")
    .rect((p.w >> 1) - 14, 12, 28, 17, "cloth0")
    .rect((p.w >> 1) - 14, 28, 28, 1, "cloth2");
  return p;
});

// ---- the clock you turn ------------------------------------------------------------------

/**
 * A clock face, 25 × 25, that shows a minute of the day: cream by day, navy
 * after dark. Stamp it in day colours.
 */
export function clockPic(minuteOfDay: number, dark: boolean): Pic {
  const p = new Pic(25, 25);
  clockDial(p, dark);
  clockHand(p, (minuteOfDay / 720) * Math.PI * 2, 4.6, dark ? "cloth0" : "ink0", true);
  clockHand(p, (minuteOfDay / 60) * Math.PI * 2, 7, dark ? "must0" : "red1", false);
  return p.dot(12, 12, "ink0");
}

function clockDial(p: Pic, dark: boolean): void {
  for (let y = 0; y < 25; y++) {
    const brass = y < 10 ? "must0" : y > 17 ? "must2" : "must1";
    for (let x = 0; x < 25; x++) {
      const d = Math.hypot(x - 12, y - 12);
      if (d >= 12.3) continue;
      const rim = d > 11.2 || (d > 8.6 && d <= 9.4);
      p.dot(x, y, rim ? "ink0" : d > 9.4 ? brass : dark ? "enam3" : "sgn0");
    }
  }
  for (let k = 0; k < 12; k++) {
    const t = (k * Math.PI) / 6;
    const mark = k % 3 ? (dark ? "enam0" : "cloth2") : dark ? "cloth0" : "ink0";
    p.dot(Math.round(12 + Math.sin(t) * 7.4), Math.round(12 - Math.cos(t) * 7.4), mark);
  }
  // a small moon and a star
  if (dark) p.dot(9, 15, "must0").dot(9, 16, "must0").dot(10, 17, "must0").dot(15, 8, "cloth0");
}

function clockHand(p: Pic, angle: number, length: number, ink: string, thick: boolean): void {
  const steps = length * 2;
  for (let i = 0; i <= steps; i++) {
    const r = (i / steps) * length;
    const x = 12 + Math.sin(angle) * r;
    const y = 12 - Math.cos(angle) * r;
    p.dot(Math.round(x), Math.round(y), ink);
    if (thick)
      p.dot(Math.round(x + Math.cos(angle) * 0.8), Math.round(y + Math.sin(angle) * 0.8), ink);
  }
}

// ---- a shop on the town map -------------------------------------------------------------------------------

export type ShopSize = "tiny" | "small" | "medium" | "large";
export type ShopShape = { width: number; noodleHeight: number; storeHeight: number; big: boolean };
export const SHOP_SHAPES: Readonly<Record<ShopSize, ShopShape>> = {
  tiny: { width: 17, noodleHeight: 21, storeHeight: 19, big: false },
  small: { width: 27, noodleHeight: 25, storeHeight: 21, big: false },
  medium: { width: 30, noodleHeight: 34, storeHeight: 30, big: true },
  large: { width: 37, noodleHeight: 36, storeHeight: 32, big: true },
};

export type ShopLook = {
  color: string;
  letter: string;
  /** Open for a coming shift, shutter down for a finished one. */
  open: boolean;
  size: ShopSize;
  /** Narrower than usual, in dots with the outline. */
  width?: number;
};

/**
 * Two kinds of shop, so that the street is not all alike: a tall one with a
 * tiled roof, or a low bright store. The job's letter decides, so a job looks
 * the same everywhere. The shape has no meaning.
 */
export const isStore = (letter: string): boolean => drawableLetter(letter).charCodeAt(0) % 2 === 1;

/** One shop. Its curtain or sign has the saved colour and the first letter of the job. */
export function shopPic(look: ShopLook): Pic {
  const shape = SHOP_SHAPES[look.size];
  const store = isStore(look.letter);
  const m = Math.min(shape.width, look.width ?? shape.width);
  const p = new Pic(m, store ? shape.storeHeight : shape.noodleHeight);
  if (store) paintStore(p, look, shape.big);
  else paintNoodleShop(p, look, shape.big);
  return p;
}

function paintShopLetter(p: Pic, y: number, look: ShopLook, big: boolean): void {
  const ink = jobInk(look.color);
  const letter = drawableLetter(look.letter);
  const mid = p.w >> 1;
  if (!big) {
    p.tiny(letter, mid - 2, y, ink);
    return;
  }
  const small = new Pic(5, 7).tiny(letter, 0, 0, "ink0");
  small.i.forEach((n, k) => {
    if (n) p.rect(mid - 5 + (k % 5) * 2, y + ((k / 5) | 0) * 2, 2, 2, ink);
  });
}

/** The low store: flat roof, a wide sign in the job's colour, a bright window. */
function paintStore(p: Pic, look: ShopLook, big: boolean): void {
  const m = p.w;
  const w = m - 2;
  const h = p.h;
  const ramp = jobRamp(look.color);
  const signHeight = big ? 17 : look.size === "tiny" ? 8 : 9;
  p.rect(1, 3, w, h - 3, "ink0").rect(2, 4, w - 2, h - 5, "con1");
  if (big) p.rect(6, 0, 9, 3, "ink0").rect(7, 1, 7, 2, "con2").rect(22, 1, 5, 2, "con3");
  p.rect(0, 2, m, 3, "ink0").rect(1, 3, w, 1, "con0");
  p.rect(2, 5, w - 2, signHeight, ramp + 1)
    .rect(2, 5, w - 2, 1, ramp + 0)
    .rect(2, 4 + signHeight, w - 2, 1, ramp + 2);
  const top = signHeight + 6;
  const high = h - top - 1;
  p.rect(3, top, w - 4, high, look.open ? "cool0" : "con3");
  if (look.open) paintStoreWindow(p, look.size, top, high, big);
  else for (let y = top; y < h - 1; y += 2) p.rect(3, y, w - 4, 1, "con4");
  paintShopLetter(p, 6, look, big);
}

/** Goods in the window and a glass door on the right. */
function paintStoreWindow(p: Pic, size: ShopSize, top: number, high: number, big: boolean): void {
  const w = p.w - 2;
  const h = p.h;
  const door = big ? 9 : size === "tiny" ? 3 : 6;
  const doorX = w - door - 1;
  p.dither(3, top, w - 4, high, "cool1", (u, v) => v * 0.5);
  const goods = [
    ["must1", "must0", "grn1"],
    ["pink1", "pink0", "must1"],
    ["nav0", "nav0", "red0"],
  ];
  goods.slice(0, size === "tiny" ? 2 : 3).forEach(([ink, light, upper], c) => {
    const x = 4 + c * (big ? 6 : 4);
    if (x >= doorX) return;
    p.rect(x, h - 4, big ? 4 : 2, 3, ink).rect(x, h - 4, big ? 4 : 2, 1, light);
    if (big) p.rect(x, h - 8, 4, 2, upper);
  });
  p.rect(doorX, top, door, high, "met2").rect(doorX + 1, top + 1, door - 2, high - 1, "cool0");
  if (size !== "tiny") p.rect(w - (door >> 1) - 1, top, 1, high, "met2");
}

/** The tall shop: tiled roof, a curtain in the job's colour, warm light behind it. */
function paintNoodleShop(p: Pic, look: ShopLook, big: boolean): void {
  const { size, open } = look;
  const m = p.w;
  const w = m - 2;
  const h = p.h;
  const ramp = jobRamp(look.color);
  const roof = big ? 9 : size === "tiny" ? 6 : 7;
  const wall = roof + 1;
  roofTiles(p, 0, big ? 1 : 0, m, roof - (big ? 1 : 0), { slope: 0.4 });
  p.rect(0, roof, m, 1, "ink0").rect(1, wall, w, h - wall, "ink0");
  p.rect(2, wall, w - 2, h - wall - 1, "wood2").rect(2, wall, 1, h - wall - 1, "wood1");
  if (big) p.rect(3, 0, w - 4, 1, "tile0");
  const curtain = wall + (big ? 2 : size === "tiny" ? 0 : 1);
  const curtainHeight = big ? 17 : size === "tiny" ? 8 : 9;
  const door = curtain + curtainHeight - 1;
  if (size !== "tiny") p.rect(3, wall, w - 4, curtain - wall, open ? "win1" : "wood4");
  p.rect(3, door, w - 4, h - door - 1, open ? "win0" : "wood4");
  if (open) paintNoodleDoor(p, size, door, big);
  else for (let y = door; y < h - 1; y += 2) p.rect(3, y, w - 4, 1, "wood5");
  p.rect(2, curtain, w - 2, curtainHeight, ramp + 1).rect(2, curtain, w - 2, 1, ramp + 0);
  p.rect(2, door, w - 2, 1, ramp + 2);
  for (let c = big ? 9 : 6; c < w - 2; c += big ? 8 : 5)
    p.dot(c, door, "ink0").dot(c, door - 1, ramp + 2);
  paintShopLetter(p, curtain + 1, look, big);
  if (open && (size === "small" || size === "large")) {
    const lantern = big ? 4 : 3;
    p.rect(w - lantern, door + 1, lantern, big ? 6 : 4, "redl").rect(
      w - lantern,
      door + 1,
      lantern,
      1,
      "ink0",
    );
  }
}

function paintNoodleDoor(p: Pic, size: ShopSize, door: number, big: boolean): void {
  const w = p.w - 2;
  const h = p.h;
  p.dither(3, door + 1, w - 4, h - door - 2, "win2", 0.4);
  for (let c = big ? 9 : 6; c < w - 2; c += big ? 7 : 4) p.rect(c, door, 1, h - door - 1, "wood4");
  if (size !== "tiny") p.rect(3, h - 3, w - 4, 2, "wood3").rect(3, h - 3, w - 4, 1, "wood1");
}

// ---- the break -----------------------------------------------------------------------

const CUP_WIDTH = 7;

/** A tea cup without a handle. Upside down it is empty. */
function teaCup(p: Pic, x: number, y: number, isFull: boolean): void {
  const foot = isFull ? y + 8 : y;
  const body = isFull ? y : y + 1;
  p.rect(x + 1, foot, CUP_WIDTH - 2, 1, "enam3")
    .rect(x, body, CUP_WIDTH, 8, "enam1")
    .rect(x, body, 1, 8, "enam0")
    .rect(x + CUP_WIDTH - 2, body, 2, 8, "enam2")
    .rect(x, body + (isFull ? 4 : 3), CUP_WIDTH - 1, 1, "cloth0");
  if (isFull) p.rect(x, y, CUP_WIDTH, 1, "cloth0").rect(x + 1, y + 1, CUP_WIDTH - 2, 1, "must2");
}

/** A round rice cracker with its band of seaweed, leaning on the cup. */
function cracker(p: Pic, x: number, y: number): void {
  const rows = [
    [2, 5],
    [1, 7],
    [0, 9],
    [0, 9],
    [0, 9],
    [0, 9],
    [0, 9],
    [1, 7],
    [2, 5],
  ] as const;
  rows.forEach(([left, w], i) => p.rect(x + left, y + i, w, 1, i < 5 ? "ceder1" : "ceder2"));
  p.dot(x + 1, y + 2, "ceder0")
    .dot(x + 7, y + 3, "ceder0")
    .dot(x + 1, y + 6, "ceder3");
  p.rect(x + 3, y, 3, 9, "rice3").rect(x + 3, y + 1, 1, 7, "leaf2");
}

/** A lunch box in its cloth, knotted on top, with the chopsticks through the knot. */
function lunchBox(p: Pic, x: number, y: number): void {
  p.line(x, y + 4, x + 10, y, "wood1");
  p.rect(x, y + 5, 11, 7, "pink1")
    .rect(x, y + 5, 11, 1, "pink0")
    .rect(x, y + 10, 11, 2, "pink2");
  p.dot(x + 2, y + 7, "cloth0")
    .dot(x + 5, y + 8, "cloth0")
    .dot(x + 8, y + 7, "cloth0")
    .dot(x + 9, y + 9, "cloth0")
    .dot(x + 3, y + 10, "cloth0");
  // the two ends of the cloth, and the knot between them
  p.rect(x + 1, y + 1, 3, 2, "pink0")
    .rect(x + 7, y + 1, 3, 2, "pink0")
    .rect(x + 3, y + 3, 5, 2, "pink1")
    .rect(x + 4, y + 3, 3, 2, "pink2");
}

const FLOOR = 13;

/** What stands on the shelf: the cup, and right of it `thing`. Five of these share a phone. */
function onShelf(w: number, isFull: boolean, thing?: (p: Pic) => void): Pic {
  const p = new Pic(w, FLOOR + 1);
  teaCup(p, 1, FLOOR - 9, isFull);
  if (thing) p.put(outline(newWith(w, thing), "ink0"), 0, 0);
  const o = outline(p, "ink0");
  if (isFull)
    for (const [x, top] of [
      [2, 0],
      [5, 1],
    ] as const)
      for (let y = 0; y < 3; y++) o.dot(x + (y % 2), top + y - 1, "cloth1");
  return o;
}

function newWith(w: number, thing: (p: Pic) => void): Pic {
  const p = new Pic(w, FLOOR + 1);
  thing(p);
  return p;
}

/** The break: the longer it is, the more there is on the shelf. Tea, a rice cracker, a lunch box. */
export const breakPics = {
  none: /* @__PURE__ */ once(() => onShelf(CUP_WIDTH + 2, false)),
  tea: /* @__PURE__ */ once(() => onShelf(CUP_WIDTH + 2, true)),
  cracker: /* @__PURE__ */ once(() => onShelf(18, true, (p) => cracker(p, 8, FLOOR - 9))),
  lunch: /* @__PURE__ */ once(() => onShelf(20, true, (p) => lunchBox(p, 8, FLOOR - 12))),
};
