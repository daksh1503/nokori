/**
 * Pictures of the quieter screens: tea cups for the break, the
 * things of the first steps, and the landing street.
 */
import { Pic, jobRamp, once, outline, spr } from "./px";
import { drawableLetter } from "./glyphs";
import { SPRITE_KEY } from "./sprites";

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
