/** The student's flat: the room of the settings, and the empty one on moving day. */
import { drawableLetter } from "./glyphs";
import type { RoomJob } from "./model";
import { Pic, jobInk, jobRamp, once, outline, seeded, spr } from "./px";
import { SPRITE_KEY, catSprites } from "./sprites";
import { foldedFuton } from "./things";
import { plantPot } from "./town";

/** Height of the edge between wall and floor. */
export const ROOM_FLOOR = 150;
const fl = ROOM_FLOOR;
/** The drawing is measured from the left edge of its middle 130 dots. */
export const roomLeft = (width: number): number => ((width - 130) / 2) | 0;

const plantSprite = /* @__PURE__ */ once(() =>
  outline(spr(".ggg.\nggGgg\n.gGg.\n.rrr.\n.rrr.", { g: "grn1", G: "grn2", r: "rust0" }), "ink0"),
);
const kettleSprite = /* @__PURE__ */ once(() =>
  outline(
    spr("....nn.....\n..mmmmmm...\n.mMMMMMMm..\nmmmmmmmmmmm\nmMmmmmmmm.m\n.MMMMMMMM..", {
      ...SPRITE_KEY,
      m: "must1",
      M: "must2",
    }),
    "ink0",
  ),
);
const schoolBag = /* @__PURE__ */ once(() =>
  outline(
    spr(
      ".gggggg.\nggGGGGgg\ngGggggGg\ngggggggg\ngGGGGGGg\ngGggggGg\ngGGGGGGg\n.gggggg.",
      SPRITE_KEY,
    ),
    "ink0",
  ),
);

/**
 * The whole room. Everything that can be set is a thing in it; the brass plate
 * on the beam is the law, and nobody can change it. permit: the work permit on
 * the wall has its stamp.
 */
export function roomPic(W: number, H: number, jobs: readonly RoomJob[], permit: boolean): Pic {
  const p = new Pic(W, H);
  const x0 = roomLeft(W);
  roomWall(p, x0);
  roomWindow(p, x0 + 8, 56);
  roomPermit(p, x0 + 60, 58, permit);
  roomBrassPlate(p, x0 + 86, 16);
  roomPoster(p, x0 + 61, 82);
  p.rect(x0 + 92, 58, 36, 2, "wood3").rect(x0 + 92, 58, 36, 1, "wood1");
  jobs.slice(0, 2).forEach((job, k) => roomUniform(p, x0 + 93 + k * 18, 60, job));
  roomTelevision(p, x0 + 94, 116);
  roomFloor(p, x0);
  p.put(foldedFuton(), x0 + 3, fl - 17);
  roomStove(p, x0 + 5, fl + 34);
  roomBagAndBooks(p, x0);
  if (W > 300) roomSides(p, x0);
  roomLight(p, x0);
  return p;
}

function roomLight(p: Pic, x0: number): void {
  p.lamp.fill(0.95);
  if (p.w > 300) p.pool(p.w / 2, fl + 20, p.w * 0.6, 130, 0.9);
  p.pool(x0 + 62, fl + 20, 100, 84, 1.05).pool(x0 + 17, fl + 52, 30, 24, 0.6);
}

function roomWall(p: Pic, x0: number): void {
  const W = p.w;
  p.rect(0, 0, W, fl, "wall1");
  p.dither(0, 0, W, fl, "wall0", (u, v) => 0.7 - v);
  p.dither(0, 60, W, fl - 60, "wall2", (u, v) => v * 0.5 - 0.1);
  for (const c of W > 300 ? [0, 86, -170, 214] : [0, 86])
    p.rect(x0 + c, 0, 4, fl, "wood3")
      .rect(x0 + c, 0, 1, fl, "wood2")
      .rect(x0 + c + 3, 0, 1, fl, "wood4");
  p.rect(0, 44, W, 4, "wood2").rect(0, 44, W, 1, "wood1").rect(0, 47, W, 1, "wood4");
  for (let k = 0; k < W; k += 16) p.rect(k, 0, 1, 14, "wood3");
  p.rect(0, 0, W, 12, "wood2").rect(0, 12, W, 2, "wood4");
  for (let k = 0; k < W; k += 16) p.rect(k, 0, 1, 12, "wood3");
}

/** The window: the town outside, curtains, a plant on the sill. */
function roomWindow(p: Pic, wx: number, wy: number): void {
  p.rect(wx - 3, wy - 3, 50, 46, "wood3")
    .rect(wx - 3, wy - 3, 50, 1, "wood1")
    .rect(wx, wy, 44, 40, "sky2");
  p.dither(wx, wy, 44, 40, "sky3", (u, v) => v * 1.2 - 0.3);
  for (const [a, b] of [
    [6, 5],
    [15, 11],
    [30, 4],
    [37, 13],
    [25, 16],
  ])
    p.dot(wx + a, wy + b, "star0");
  p.rect(wx, wy + 24, 44, 16, "far1");
  for (let k = 0; k < 6; k++)
    p.rect(wx + 4 - k, wy + 19 + k, 16 + k * 2, 1, "far3").rect(
      wx + 28 - k,
      wy + 15 + k * 1,
      14 + k,
      1,
      "far2",
    );
  p.rect(wx + 27, wy + 21, 17, 19, "far2")
    .rect(wx + 8, wy + 28, 6, 6, "farw")
    .rect(wx + 32, wy + 25, 6, 6, "farw")
    .rect(wx + 11, wy + 28, 1, 6, "far2")
    .rect(wx + 35, wy + 25, 1, 6, "far2");
  p.rect(wx + 21, wy, 2, 40, "wood3").rect(wx, wy + 19, 44, 1, "wood3");
  for (const [a, f] of [
    [-6, 1],
    [42, -1],
  ])
    for (let c = 0; c < 9; c++)
      p.rect(wx + a + c, wy - 5, 1, 48 - (c % 3), "cor" + [0, 1, 2][(c + (f > 0 ? 0 : 1)) % 3]);
  p.rect(wx - 8, wy - 6, 60, 2, "wood4");
  p.rect(wx - 4, wy + 43, 52, 3, "wood1").rect(wx - 4, wy + 46, 52, 1, "wood4");
  p.put(plantSprite(), wx + 34, wy + 37);
}

function roomPermit(p: Pic, cx: number, cy: number, stamped: boolean): void {
  p.rect(cx, cy, 24, 18, "wood4")
    .rect(cx + 1, cy + 1, 22, 16, "cloth0")
    .rect(cx + 3, cy + 4, 7, 8, "wat0")
    .rect(cx + 5, cy + 5, 3, 3, "skin1")
    .rect(cx + 4, cy + 9, 5, 3, "must1")
    .rect(cx + 12, cy + 4, 9, 1, "met3")
    .rect(cx + 12, cy + 7, 7, 1, "met2")
    .rect(cx + 12, cy + 9, 8, 1, "met2");
  if (stamped) p.rect(cx + 15, cy + 11, 5, 4, "red1").rect(cx + 16, cy + 12, 3, 2, "cloth0");
}

/** The law, on a brass plate screwed to the beam. The words stand in the text box, not here. */
function roomBrassPlate(p: Pic, qx: number, qy: number): void {
  p.rect(qx, qy, 42, 26, "ink0")
    .rect(qx + 1, qy + 1, 40, 24, "must1")
    .rect(qx + 1, qy + 1, 40, 1, "must0")
    .rect(qx + 1, qy + 24, 40, 1, "must3")
    .rect(qx + 3, qy + 3, 36, 20, "enam3");
  p.rect(qx + 12, qy + 6, 18, 2, "sgn0").rect(qx + 7, qy + 11, 28, 1, "must0");
  p.rect(qx + 7, qy + 14, 24, 1, "must0").rect(qx + 7, qy + 17, 27, 1, "must0");
  for (const [a, c] of [
    [2, 2],
    [39, 2],
    [2, 23],
    [39, 23],
  ])
    p.dot(qx + a, qy + c, "ink0");
}

/** A poster of a field in flower: the vacations. */
function roomPoster(p: Pic, px: number, py: number): void {
  p.rect(px, py, 22, 30, "cloth0")
    .box(px, py, 22, 30, "cloth2")
    .rect(px + 2, py + 2, 18, 11, "wat0")
    .rect(px + 2, py + 13, 18, 9, "grn1");
  p.dither(px + 2, py + 13, 18, 9, "nano0", (u, v) => 0.2 + v * 0.9);
  p.rect(px + 13, py + 4, 4, 4, "must0")
    .rect(px + 3, py + 24, 14, 1, "ink1")
    .rect(px + 3, py + 26, 9, 1, "met2");
}

/** A uniform on its hook, in the colour of the job. */
function roomUniform(p: Pic, x: number, y: number, job: RoomJob): void {
  const J = jobRamp(job.color);
  p.rect(x + 7, y, 2, 3, "met1").rect(x + 3, y + 3, 10, 2, "met2");
  p.rect(x + 1, y + 5, 14, 24, "ink0")
    .rect(x, y + 7, 16, 8, "ink0")
    .rect(x + 2, y + 5, 12, 23, J + 1)
    .rect(x + 1, y + 8, 2, 6, J + 1)
    .rect(x + 13, y + 8, 2, 6, J + 2)
    .rect(x + 2, y + 5, 3, 22, J + 0)
    .rect(x + 11, y + 6, 3, 22, J + 2)
    .rect(x + 6, y + 5, 4, 4, "ink0")
    .rect(x + 6, y + 5, 4, 3, "wall2");
  p.rect(x + 5, y + 19, 7, 6, J + 2).rect(x + 5, y + 19, 7, 1, J + 0);
  const ink = jobInk(job.color) === "ink0" ? "ink0" : "cloth0";
  p.tiny(drawableLetter(job.letter), x + 6, y + 11, ink);
}

/** A small television on a crate. Its screen is drawn by the caller. */
function roomTelevision(p: Pic, tx: number, ty: number): void {
  p.rect(tx, ty + 24, 34, 13, "must2")
    .box(tx, ty + 24, 34, 13, "ink0")
    .rect(tx + 1, ty + 25, 32, 1, "must1")
    .rect(tx + 5, ty + 29, 9, 3, "must3")
    .rect(tx + 20, ty + 29, 9, 3, "must3");
  p.rect(tx + 2, ty, 30, 24, "ink0")
    .rect(tx + 3, ty + 1, 28, 22, "wood3")
    .rect(tx + 3, ty + 1, 28, 1, "wood1")
    .rect(tx + 5, ty + 3, 20, 17, "ink0")
    .rect(tx + 27, ty + 4, 2, 2, "met1")
    .rect(tx + 27, ty + 8, 2, 2, "met1");
  for (let k = 0; k < 4; k++) p.rect(tx + 26, ty + 13 + k * 2, 4, 1, "wood4");
  p.line(tx + 14, ty - 1, tx + 8, ty - 10, "met2").line(tx + 16, ty - 1, tx + 23, ty - 9, "met2");
}

function roomFloor(p: Pic, x0: number): void {
  const W = p.w;
  const H = p.h;
  p.rect(0, fl, W, H - fl, "tat1");
  for (let y = fl; y < H; y++)
    for (let x = 0; x < W; x++) if ((x + (y >> 1)) % 3 === 0) p.dot(x, y, "tat0");
  p.dither(0, fl, W, 5, "tat2", 0.5);
  p.rect(0, fl, W, 1, "wood4");
  for (const y of [fl + 26, fl + 62, fl + 104]) p.rect(0, y, W, 2, "tat3");
  for (const [x, y, h] of [
    [44, 1, 25],
    [98, 28, 34],
    [26, 64, 40],
  ])
    p.rect(x0 + x, fl + y, 2, h, "tat3");
}

/** The paraffin stove with a kettle on it. */
function roomStove(p: Pic, sx: number, sy: number): void {
  p.rect(sx, sy + 8, 24, 24, "ink0")
    .rect(sx + 1, sy + 9, 22, 22, "met1")
    .rect(sx + 1, sy + 9, 22, 1, "met0")
    .rect(sx + 20, sy + 10, 3, 21, "met2")
    .rect(sx + 3, sy + 13, 16, 12, "ink0")
    .rect(sx + 4, sy + 14, 14, 10, "win2")
    .rect(sx + 6, sy + 15, 10, 8, "win1")
    .rect(sx + 9, sy + 16, 4, 6, "win0");
  for (let k = 0; k < 14; k += 3) p.rect(sx + 4 + k, sy + 13, 1, 12, "met3");
  p.rect(sx + 3, sy + 27, 4, 2, "red1")
    .rect(sx - 1, sy + 31, 26, 2, "ink0")
    .rect(sx + 1, sy + 7, 22, 1, "met3");

  p.put(kettleSprite(), sx + 5, sy);
}

function roomBagAndBooks(p: Pic, x0: number): void {
  p.put(schoolBag(), x0 + 116, fl + 50);
  p.rect(x0 + 4, fl + 76, 20, 4, "nav0")
    .rect(x0 + 4, fl + 79, 20, 1, "cloth1")
    .rect(x0 + 6, fl + 72, 17, 4, "must1")
    .rect(x0 + 6, fl + 75, 17, 1, "cloth1")
    .rect(x0 + 3, fl + 80, 22, 1, "tat3");
}

// ---- what a wide screen sees of the rest of the flat ----------------------------------------

/** The closet and the desk on the left, the little kitchen on the right. */
function roomSides(p: Pic, x0: number): void {
  const left = Math.max(4, x0 - 160);
  roomCloset(p, left);
  roomBookshelf(p, left + 84);
  const kitchen = x0 + 142;
  const width = Math.min(150, p.w - kitchen - 4);
  kitchenWall(p, kitchen, width);
  kitchenCounter(p, kitchen, width);
  kitchenFridge(p, kitchen);
  p.pool(kitchen + 60, 80, 60, 50, 0.7);
  p.rect(x0 - 70, fl + 40, 34, 9, "cor2")
    .rect(x0 - 68, fl + 38, 30, 9, "cor1")
    .rect(x0 - 68, fl + 38, 30, 1, "cor0");
  p.rect(x0 + 168, fl + 46, 34, 9, "pink2")
    .rect(x0 + 170, fl + 44, 30, 9, "pink1")
    .rect(x0 + 170, fl + 44, 30, 1, "pink0");
}

/** Sliding paper doors with painted waves. */
function roomCloset(p: Pic, lx: number): void {
  p.rect(lx, 52, 74, fl - 52, "ink0");
  for (const k of [0, 37]) {
    p.rect(lx + 1 + k, 53, 36, fl - 54, "fusu0")
      .dither(lx + 1 + k, 53, 36, fl - 54, "fusu1", (u, v) => v * 0.5)
      .box(lx + 1 + k, 53, 36, fl - 54, "wood4")
      .rect(lx + 1 + k, 84, 36, 14, "fusu1");
    for (let c = 0; c < 34; c++)
      p.dot(lx + 2 + k + c, 90 + Math.round(Math.sin(c * 0.3 + k) * 3), "grn1");
    p.rect(lx + (k ? 40 : 32), 104, 3, 5, "ink1");
  }
}

function roomBookshelf(p: Pic, bx: number): void {
  p.rect(bx, 66, 58, fl - 66, "wood4").box(bx, 66, 58, fl - 66, "ink0");
  const random = seeded(19);
  for (let r = 0; r < 3; r++) rowOfBooks(p, bx, 69 + r * 21, random);
  p.put(catSprites().sit[1], bx + 38, 55).put(plantSprite(), bx + 5, 60);
}

function rowOfBooks(p: Pic, bx: number, y: number, R: () => number): void {
  const cs = ["red1", "nav0", "grn2", "must1", "cloth0", "pink1", "wat1", "rust0", "enam1"];
  p.rect(bx + 2, y, 54, 18, "wood5");
  let c = 0;
  while (c < 49) {
    const n = 2 + ((R() * 3) | 0),
      hh = 11 + ((R() * 6) | 0);
    if (R() < 0.12) {
      c += 4;
      continue;
    }
    const q = cs[(R() * cs.length) | 0];
    p.rect(bx + 3 + c, y + 18 - hh, n, hh, q).rect(bx + 3 + c, y + 20 - hh, n, 1, "cloth0");
    c += n;
  }
  p.rect(bx + 1, y + 18, 56, 2, "wood2").rect(bx + 1, y + 18, 56, 1, "wood1");
}

/** Tiles, a window, cups on a shelf and pans under it. */
function kitchenWall(p: Pic, kx: number, kw: number): void {
  for (let y = 52; y < 116; y++)
    for (let x = 0; x < kw; x++)
      p.dot(kx + x, y, x % 8 === 0 || (y - 52) % 8 === 0 ? "con2" : "cloth0");
  p.rect(kx + 34, 60, 44, 30, "wood3")
    .rect(kx + 36, 62, 40, 26, "wof0")
    .dither(kx + 36, 62, 40, 26, "wof1", (u, v) => v)
    .rect(kx + 55, 60, 2, 30, "wood3");
  p.rect(kx + 84, 62, 40, 3, "wood2").rect(kx + 84, 62, 40, 1, "wood1");
  for (const [a, c] of [
    [86, "nav0"],
    [94, "cloth0"],
    [102, "must1"],
    [110, "grn2"],
  ] as const)
    p.rect(kx + a, 55, 6, 7, c)
      .rect(kx + a, 55, 6, 1, "cloth0")
      .rect(kx + a + 5, 56, 1, 6, "ink1");
  for (const a of [88, 97, 106])
    p.rect(kx + a, 65, 1, 5, "met2")
      .rect(kx + a - 1, 70, 4, 6, "met1")
      .rect(kx + a - 1, 75, 4, 1, "met3");
}

/** The sink and one ring with a red pot. */
function kitchenCounter(p: Pic, kx: number, kw: number): void {
  p.rect(kx + 26, 110, kw - 26, fl - 110, "ink0")
    .rect(kx + 27, 111, kw - 28, 5, "met1")
    .rect(kx + 27, 111, kw - 28, 1, "met0")
    .rect(kx + 27, 116, kw - 28, fl - 117, "wood2");
  for (let c = 0; c < kw - 40; c += 28)
    p.box(kx + 29 + c, 118, 26, fl - 120, "wood4").rect(kx + 50 + c, 122, 2, 6, "met1");
  p.rect(kx + 42, 108, 22, 4, "met3")
    .rect(kx + 52, 98, 2, 11, "met1")
    .rect(kx + 46, 98, 8, 2, "met1");
  p.rect(kx + 86, 106, 22, 5, "ink1")
    .rect(kx + 88, 98, 18, 8, "red1")
    .rect(kx + 88, 98, 18, 1, "red0")
    .rect(kx + 106, 100, 6, 2, "ink0")
    .rect(kx + 87, 95, 20, 3, "met1")
    .rect(kx + 95, 93, 4, 2, "ink0");
}

function kitchenFridge(p: Pic, kx: number): void {
  p.rect(kx, 92, 24, fl - 92, "ink0")
    .rect(kx + 1, 93, 22, fl - 94, "cloth1")
    .rect(kx + 1, 93, 2, fl - 94, "cloth0")
    .rect(kx + 1, 110, 22, 1, "met3")
    .rect(kx + 19, 98, 2, 8, "met2")
    .rect(kx + 19, 114, 2, 12, "met2")
    .rect(kx + 6, 97, 6, 5, "must0")
    .rect(kx + 8, 116, 7, 6, "pink1");
}

// ---- things that stand in front of the student -------------------------------------------------

/** The low heated table with its quilt. */
export const heatedTable = /* @__PURE__ */ once(() => {
  const p = new Pic(76, 30);
  for (let y = 6; y < 30; y++) {
    const g = Math.round((y - 6) * 0.28);
    for (let x = 7 - g; x < 69 + g; x++)
      p.dot(x, y, "nav" + (y > 27 ? 2 : (x + (y >> 2)) % 12 < 2 ? 0 : x > 52 ? 2 : 1));
  }
  for (let k = 0; k < 7; k++) p.rect(9 + k * 9, 14 + (k % 2) * 6, 3, 3, "cloth0");
  p.rect(3, 0, 70, 7, "wood2")
    .rect(3, 0, 70, 4, "wood1")
    .rect(4, 0, 68, 1, "wood0")
    .rect(3, 6, 70, 1, "wood4");
  return outline(p, "ink0");
});

/** Tangerines in a bowl. */
export const tangerines = /* @__PURE__ */ once(() =>
  outline(
    spr(
      `
...gg....
..ccJ....
.cccJcc..
cccJcccJ.
CcCCcCCC.
nnnnnnnnn
.NNNNNNN.`,
      SPRITE_KEY,
    ),
    "ink0",
  ),
);

/** The lamp over the table; its cord changes day and night. */
export const pendantLamp = /* @__PURE__ */ once(() => {
  const p = new Pic(34, 46);
  p.rect(16, 0, 1, 26, "ink1");
  for (let y = 0; y < 9; y++) {
    const g = 6 + Math.round(y * 1.15);
    p.rect(17 - g, 26 + y, g * 2, 1, y < 2 ? "wood3" : "lamp1").rect(17 - g, 26 + y, 2, 1, "sgn0");
  }
  p.rect(1, 34, 32, 2, "wood3").rect(9, 36, 16, 2, "lamp0");
  return p;
});

/** The first dot of the corridor in front of the mats, and how deep it is at most. */
export const CORRIDOR_TOP = 254;

/**
 * What a tall window sees in front of the mats: the sill of the paper doors and
 * the polished boards of the corridor, with the student's slippers and what has
 * found no other place.
 */
export function roomCorridor(p: Pic, x0: number): void {
  const y0 = CORRIDOR_TOP;
  if (p.h <= y0) return;
  const W = p.w;
  p.rect(0, y0 - 1, W, 1, "tat3")
    .rect(0, y0, W, 4, "wood1")
    .rect(0, y0, W, 1, "wood0");
  p.rect(0, y0 + 2, W, 1, "wood3").rect(0, y0 + 4, W, 1, "wood5");
  const random = seeded(23);
  for (let y = y0 + 5, row = 0; y < p.h; y += 11, row++) {
    p.rect(0, y, W, 11, "wood2")
      .rect(0, y, W, 1, "wood1")
      .rect(0, y + 10, W, 1, "wood4");
    p.dither(0, y + 1, W, 9, "wood3", 0.12);
    for (let x = -((random() * 90) | 0); x < W; x += 90 + ((random() * 30) | 0)) {
      p.rect(x, y, 1, 11, "wood4").rect(x + 12, y + 4, 22, 1, "wood3");
      p.rect(x + 40, y + 7, 14, 1, "wood3");
    }
  }
  p.shade(0, y0 + 5, W, 4, 0.25);
  if (p.h < y0 + 18) return;
  slippers(p, x0 + 58, y0 + 9);
  if (W <= 300) return;
  movingBox(p, x0 + 152, y0 + 14, 5);
  plantPot(p, x0 - 26, y0 + 20, 12);
  plantPot(p, x0 - 44, y0 + 22, 8);
}

/** A pair, seen from above, with the toes to the street. */
function slippers(p: Pic, x: number, y: number): void {
  for (const k of [0, 9]) {
    p.rect(x + k, y, 7, 12, "ink0").rect(x + k + 1, y + 1, 5, 10, "cor1");
    p.rect(x + k + 1, y + 1, 5, 5, "cor2").rect(x + k + 1, y + 5, 5, 1, "cor3");
    p.rect(x + k + 1, y + 1, 5, 1, "cor0");
  }
}

// ---- things that change with the settings -------------------------------------------------------

/** One month of a calendar, Monday first. */
export type MonthPage = {
  /** Empty places before the first day, 0 to 6. */
  lead: number;
  /** One entry for each day of the month: whether it is marked in yellow. */
  marked: readonly boolean[];
};

/** The sheet with its line round it. The name of the month is real text and stands in the free strip. */
export const MONTH_WIDTH = 24;
export const MONTH_HEIGHT = 31;

/** One sheet of the wall calendar: a red binding, room for the name of the month, the days. */
export function monthPic({ lead, marked }: MonthPage): Pic {
  const p = new Pic(MONTH_WIDTH - 2, MONTH_HEIGHT - 2);
  p.rect(0, 0, p.w, p.h, "cloth0").rect(0, 0, p.w, 2, "red1").rect(0, 0, p.w, 1, "red0");
  marked.forEach((isMarked, day) => {
    const place = lead + day;
    const x = 1 + (place % 7) * 3;
    const y = 11 + ((place / 7) | 0) * 3;
    p.rect(x, y, 2, 2, isMarked ? "nano1" : "met1");
    if (isMarked) p.rect(x, y + 1, 2, 1, "must1");
  });
  return outline(p, "ink0");
}

/** "risky": an orange warning slip looks out of it. "blank": the mode is not known. */
export type RoomBook = "plain" | "risky" | "blank";

/** The thick book of the limits, with a red ribbon in it. */
export function lawBookPic(look: RoomBook): Pic {
  const p = new Pic(20, 25);
  const y = 4;
  if (look === "risky")
    p.rect(8, 0, 7, 6, "rust0").rect(11, 1, 1, 2, "cloth0").dot(11, 4, "cloth0");
  p.rect(0, y, 17, 21, "enam2").rect(0, y, 3, 21, "enam3").rect(3, y, 14, 1, "enam1");
  p.rect(17, y + 1, 3, 19, "cloth1")
    .rect(18, y + 1, 1, 19, "cloth2")
    .rect(17, y + 20, 3, 1, "enam3");
  if (look !== "blank")
    p.box(5, y + 3, 10, 14, "must1")
      .rect(7, y + 6, 6, 1, "must0")
      .rect(7, y + 8, 6, 1, "must0")
      .rect(9, y + 11, 2, 4, "must0")
      .rect(8, y + 12, 4, 2, "must0")
      .rect(12, y + 17, 2, 4, "red1");
  p.rect(0, y + 4, 3, 1, "must1").rect(0, y + 16, 3, 1, "must1");
  return outline(p, "ink0");
}

/** The rail the uniforms hang on, as long as anybody needs it. */
export const RAIL_LENGTH = 240;
export const railPic = /* @__PURE__ */ once(() => {
  const p = new Pic(RAIL_LENGTH, 5);
  p.rect(0, 0, p.w, 5, "wood2").rect(0, 0, p.w, 1, "wood0").rect(0, 4, p.w, 1, "wood4");
  for (let x = 6; x < p.w; x += 37) p.rect(x, 2, 11, 1, "wood3").rect(x + 17, 3, 7, 1, "wood3");
  return p;
});

/** A hanger with nothing on it, for a job that is still to come. */
export const hangerPic = /* @__PURE__ */ once(() => {
  const p = new Pic(22, 12);
  p.rect(10, 0, 3, 1, "met2").rect(12, 1, 1, 2, "met2").rect(10, 3, 2, 2, "met2");
  p.line(10, 5, 1, 10, "wood1").line(11, 5, 20, 10, "wood2").rect(1, 10, 20, 2, "wood2");
  p.rect(1, 10, 20, 1, "wood1");
  return outline(p, "ink0");
});

// ---- moving day --------------------------------------------------------------------------------

/** The empty room of the first steps, with two boxes. The floor begins half way down. */
export function movingRoomPic(W: number, H: number): Pic {
  const p = new Pic(W, H);
  const floor = Math.round(H * 0.5);
  emptyWall(p, floor);
  emptyFloor(p, floor);
  movingBox(p, 14, floor, 0);
  movingBox(p, W - 38, floor, 6);
  p.lamp.fill(0.7);
  return p.pool(W / 2, floor - 10, W * 0.7, 110, 1.3);
}

function emptyWall(p: Pic, floor: number): void {
  const W = p.w;
  p.rect(0, 0, W, floor, "wall1").dither(0, 0, W, floor, "wall0", (u, v) => 0.7 - v);
  p.dither(0, floor - 50, W, 50, "wall2", (u, v) => v * 0.5);
  for (let x = roomLeft(W) - 86 * 4; x < W; x += 86) {
    if (x > -4) p.rect(x, 0, 4, floor, "wood3").rect(x, 0, 1, floor, "wood2");
  }
  p.rect(0, 34, W, 4, "wood2").rect(0, 34, W, 1, "wood1");
}

function emptyFloor(p: Pic, floor: number): void {
  const W = p.w;
  const H = p.h;
  p.rect(0, floor, W, H - floor, "tat1");
  for (let y = floor; y < H; y++) {
    for (let x = 0; x < W; x++) if ((x + (y >> 1)) % 3 === 0) p.dot(x, y, "tat0");
  }
  p.rect(0, floor, W, 1, "wood4").rect(0, floor + 34, W, 2, "tat3");
}

function movingBox(p: Pic, x: number, floor: number, taller: number): void {
  const y = floor - 8 - taller;
  p.rect(x, y, 26, 20 + taller, "ink0").rect(x + 1, y + 1, 24, 18 + taller, "ceder1");
  p.rect(x + 1, y + 1, 24, 1, "ceder0").rect(x + 11, y + 1, 4, 18 + taller, "ceder0");
  p.rect(x + 21, floor - 6, 4, 17, "ceder2");
}
