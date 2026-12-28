/**
 * Pictures of the quieter screens: the cork board, tea cups for the break, the
 * things of the first steps, and the landing street.
 */
import { Pic, jobRamp, once, outline, seeded, spr } from "./px";
import { drawableLetter } from "./glyphs";
import { SPRITE_KEY, treeSprites } from "./sprites";
import { planks } from "./town";

/** The big cork board on its wooden wall. top: where the board begins. */
export function corkPic(W: number, H: number, top: number): Pic {
  const p = new Pic(W, H);
  planks(p, 0, 0, W, H, 3, 9);
  p.dither(0, 0, W, 12, "wood5", (u, v) => 0.9 - v);
  corkBoard(p, 2, top, W - 4, H - top - 6);
  p.lamp.fill(0.95);
  return p.pool(W / 2, top + 10, W * 0.7, H * 0.7, 1.0);
}

function corkBoard(p: Pic, x: number, y: number, w: number, hh: number): void {
  const R = seeded(51);
  p.rect(x, y, w, hh, "ink0")
    .rect(x + 1, y + 1, w - 2, hh - 2, "wood1")
    .rect(x + 1, y + 1, w - 2, 1, "wood0")
    .rect(x + 1, y + 1, 1, hh - 2, "wood0")
    .rect(x + w - 3, y + 2, 2, hh - 3, "wood3")
    .rect(x + 1, y + hh - 3, w - 2, 2, "wood3")
    .rect(x + 4, y + 4, w - 8, hh - 8, "wood4")
    .rect(x + 5, y + 5, w - 10, hh - 10, "ceder2");
  p.dither(x + 5, y + 5, w - 10, hh - 10, "ceder1", 0.3);
  for (let k = 0; k < (w * hh) / 26; k++)
    p.dot(
      x + 5 + ((R() * (w - 10)) | 0),
      y + 5 + ((R() * (hh - 10)) | 0),
      R() < 0.5 ? "ceder3" : "wood0",
    );
  p.dither(x + 5, y + 5, w - 10, 4, "ceder3", (u, v) => 0.8 - v);
  for (let k = 0; k < 14; k++) {
    const a = x + 10 + ((R() * (w - 20)) | 0),
      b = y + 12 + ((R() * (hh - 24)) | 0);
    p.rect(a, b, 1, 1, "wood5");
  }
}

/** A cup of tea for the break; steam: 0 (empty) to 4. */
export function cupPic(steam: number): Pic {
  const lv = steam;
  const p = new Pic(16, 14);
  p.rect(1, 2, 11, 9, "enam1")
    .rect(1, 2, 1, 9, "enam0")
    .rect(10, 2, 2, 9, "enam2")
    .rect(2, 11, 9, 1, "enam3")
    .rect(3, 5, 6, 1, "cloth0")
    .rect(3, 7, 6, 1, "cloth0")
    .rect(12, 4, 3, 1, "enam1")
    .rect(14, 5, 1, 3, "enam1")
    .rect(12, 8, 3, 1, "enam2");
  p.rect(1, 1, 11, 2, "cloth0");
  if (lv) p.rect(2, 2, 9, 1, "must2");
  const o = outline(p, "ink0");
  for (let k = 0; k < lv; k++)
    for (let y = 0; y < 3; y++) o.dot(3 + k * 3 + (y % 2), -1 + y, "cloth1");
  return o;
}

export const pencilSprite = /* @__PURE__ */ once(() =>
  outline(
    spr(
      `
.........rr
........rrm
.......yym.
......yyY..
.....yyY...
....yyY....
...yyY.....
..wyY......
.nww.......
.nn........`,
      { r: "pink1", m: "met1", y: "must0", Y: "must2", w: "skin0", n: "ink1" },
    ),
    "ink0",
  ),
);

// ---- the first steps -----------------------------------------------------------------

/** The work permit, with or without its red stamp. */
export function permitPic(stamped: boolean): Pic {
  const p = new Pic(60, 40);
  p.rect(0, 0, 60, 40, "cloth0").box(0, 0, 60, 40, "cloth2").box(2, 2, 56, 36, "wat1");
  p.rect(6, 9, 14, 18, "wat0");
  p.put(spr(".kkkk.\nkkkkkk\nkssssk\n.seses\n.ssss.\nffffff\njjjjjj\njjjjjj", SPRITE_KEY), 10, 17);
  p.rect(6, 5, 30, 2, "ink1")
    .rect(25, 11, 26, 1, "met3")
    .rect(25, 15, 20, 1, "met2")
    .rect(25, 19, 24, 1, "met2")
    .rect(25, 23, 16, 1, "met2")
    .rect(6, 31, 22, 1, "met2")
    .rect(6, 34, 30, 1, "met2");
  if (stamped) {
    p.box(41, 25, 13, 11, "red1").rect(43, 27, 9, 1, "red1").rect(43, 30, 9, 1, "red1");
    p.rect(43, 33, 9, 1, "red1").rect(47, 26, 1, 9, "red1");
  }
  return outline(p, "ink0");
}

/** A jar of pickled plums for the safety buffer; up to 12 plums. */
export function plumJarPic(plums: number): Pic {
  const p = new Pic(26, 30);
  p.rect(6, 0, 14, 3, "red1").rect(6, 0, 14, 1, "red0").rect(7, 3, 12, 2, "met1");
  for (let y = 5; y < 29; y++) {
    const corner = y < 8 ? 8 - y : y > 26 ? y - 26 : 0;
    p.rect(2 + corner, y, 22 - corner * 2, 1, "cool1");
  }
  p.dither(2, 6, 22, 22, "cool0", (u) => 0.9 - u * 1.4);
  for (let k = 0; k < Math.min(12, plums); k++) {
    const row = (k / 3) | 0;
    plum(p, 4 + (k % 3) * 6 + (row % 2), 22 - row * 5);
  }
  p.rect(4, 9, 1, 14, "cloth0").rect(2, 28, 22, 1, "cool3");
  return outline(p, "ink0");
}

function plum(p: Pic, x: number, y: number): void {
  p.rect(x, y + 1, 6, 4, "red1")
    .rect(x + 1, y, 4, 6, "red1")
    .rect(x + 1, y + 1, 2, 1, "red0");
  p.rect(x + 1, y + 5, 4, 1, "red2").dot(x + 2, y + 3, "red2");
}

/** A uniform on a hanger in the job's colour, with the job's first letter. */
export function uniformPic(color: string, letter: string): Pic {
  const J = jobRamp(color);
  const p = new Pic(22, 30);
  p.rect(10, 0, 2, 3, "met1").rect(5, 3, 12, 1, "met2");
  p.rect(3, 4, 16, 25, J + 1)
    .rect(0, 6, 4, 9, J + 1)
    .rect(18, 6, 4, 9, J + 2)
    .rect(0, 6, 1, 9, J + 0)
    .rect(3, 4, 3, 25, J + 0)
    .rect(15, 5, 4, 24, J + 2)
    .rect(8, 4, 6, 4, "wall2")
    .rect(5, 19, 12, 8, J + 2)
    .rect(5, 19, 12, 1, J + 0);
  p.rect(8, 10, 7, 7, "cloth0");
  p.tiny(drawableLetter(letter), 10, 10, "ink0");
  return outline(p, "ink0");
}

/** A postcard of a flowering field: the long vacation. */
export const flowerCard = /* @__PURE__ */ once(() => {
  const p = new Pic(44, 54);
  p.rect(0, 0, 44, 54, "cloth0")
    .box(0, 0, 44, 54, "cloth2")
    .rect(3, 3, 38, 20, "wat0")
    .rect(3, 14, 38, 9, "wat1")
    .rect(3, 20, 38, 20, "grn1");
  p.dither(3, 20, 38, 20, "nano0", (u, v) => 0.15 + v * 0.9);
  p.rect(28, 6, 7, 7, "must0");
  for (const [a, b] of [
    [8, 9],
    [16, 7],
  ])
    p.rect(a, b, 8, 2, "cloth0").rect(a + 2, b - 1, 4, 1, "cloth0");
  p.put(treeSprites()[0], 6, 13).rect(5, 44, 26, 2, "ink1").rect(5, 48, 18, 1, "met2");
  return outline(p, "ink0");
});

/** The torch for the evening the power is out. */
export const torchSprite = /* @__PURE__ */ once(() =>
  outline(spr("yy.......\nyymmmmmm.\nyymmmmmm.\nyy.......", { y: "lamp0", m: "met3" }), "ink0"),
);

// ---- the landing street ----------------------------------------------------------------

/** Pavement and road under the row of days; the sky above stays see-through. gy: the kerb. */
export function landingRoadPic(W: number, H: number, gy: number): Pic {
  const p = new Pic(W, H);
  p.rect(0, gy, W, 9, "con1")
    .rect(0, gy, W, 1, "con0")
    .dither(0, gy, W, 9, "con2", 0.15)
    .rect(0, gy + 9, W, 2, "con3")
    .rect(0, gy + 11, W, H, "asp1")
    .dither(0, gy + 11, W, H, "asp2", 0.3);
  for (let k = 0; k < W; k += 16) p.rect(k + 3, gy + 22, 9, 1, "cloth1");
  p.lamp.fill(0.75);
  return p;
}
