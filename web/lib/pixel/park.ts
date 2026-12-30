/** The small park beside the town map on wide screens, with the guide board that explains the map. */
import { plotSwatch } from "./map";
import { NEUTRAL_JOB, Pic, once } from "./px";
import { shopPic } from "./shop";
import { catSprites, treeSprites } from "./sprites";
import { futonSprites } from "./things";
import { roofTiles } from "./town";

const PARK = { width: 196, height: 104 };
const BOARD = { x: 38, y: 6, w: 104, h: 58 };
const FOOT = 82;

/** Trees, a pond, a bench with a cat on it, and the board. What is not drawn is the meadow behind. */
export const parkPic = /* @__PURE__ */ once((): Pic => {
  const p = new Pic(PARK.width, PARK.height);
  pathTo(p);
  pond(p, 158, 90);
  const [round, tall] = [treeSprites()[0]!, treeSprites()[1]!];
  p.put(round, 4, FOOT - round.h - 6)
    .put(tall, 18, FOOT - tall.h)
    .put(round, 172, FOOT - round.h - 10);
  p.put(tall, 154, FOOT - tall.h - 6);
  guideBoard(p);
  bench(p, 6, 96);
  p.lamp.fill(0.6);
  return p.pool(BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h / 2, 80, 54, 1.4);
});

function pathTo(p: Pic): void {
  for (let y = FOOT - 2; y < p.h; y++) {
    const half = 15 + (y - FOOT) * 1.1 + Math.sin(y) * 0.8;
    const mid = BOARD.x + BOARD.w / 2 + (y - FOOT) * 0.4;
    p.rect(Math.round(mid - half), y, Math.round(half * 2), 1, "pla2");
    p.dither(Math.round(mid - half), y, Math.round(half * 2), 1, "pla1", 0.55);
  }
}

function pond(p: Pic, cx: number, cy: number): void {
  for (let y = -10; y <= 10; y++) {
    for (let x = -28; x <= 28; x++) {
      const far = Math.hypot(x / 28, y / 10);
      if (far > 1) continue;
      p.dot(
        cx + x,
        cy + y,
        far > 0.86 ? "con1" : far > 0.76 ? "wat2" : (x + y * 5) % 17 === 0 ? "wat0" : "wat1",
      );
    }
  }
}

function bench(p: Pic, x: number, foot: number): void {
  p.rect(x + 3, foot - 6, 2, 6, "met4").rect(x + 27, foot - 6, 2, 6, "met4");
  p.rect(x, foot - 8, 32, 3, "ink0")
    .rect(x + 1, foot - 8, 30, 1, "wood1")
    .rect(x + 1, foot - 7, 30, 1, "wood2");
  const cat = catSprites().sit[0]!;
  p.put(cat, x + 9, foot - 7 - cat.h);
}

/** A roofed board on two posts: a little town with everything the map can show. */
function guideBoard(p: Pic): void {
  const { x, y, w, h } = BOARD;
  for (const post of [x + 7, x + w - 11])
    p.rect(post, y + h - 2, 5, FOOT - y - h + 2, "ink0").rect(
      post + 1,
      y + h - 2,
      3,
      FOOT - y - h + 1,
      "wood3",
    );
  p.rect(x, y + 8, w, h - 8, "ink0")
    .rect(x + 1, y + 9, w - 2, h - 10, "wood2")
    .rect(x + 1, y + 9, w - 2, 1, "wood0");
  p.rect(x + 4, y + 13, w - 8, h - 18, "ink0").rect(x + 5, y + 14, w - 10, h - 20, "cloth0");
  const swatches = [plotSwatch("sign"), plotSwatch("snow"), plotSwatch("flowers")];
  const shop = shopPic({ color: NEUTRAL_JOB, letter: "A", open: true, size: "tiny" });
  let at = x + 9;
  for (const pic of [...swatches.slice(0, 2), shop]) {
    p.put(cropped(pic, 26, 22), at, y + 38 - Math.min(22, pic.h));
    at += Math.min(26, pic.w) + 4;
  }
  p.rect(x + 5, y + 41, w - 10, 9, "asp2");
  for (let a = x + 9; a < x + w - 8; a += 9) p.rect(a, y + 45, 5, 1, "cloth1");
  p.put(futonSprites().nap, x + w - 34, y + 36);
  roofTiles(p, x - 5, y, w + 10, 9, { slope: 0.5 });
}

const cropped = (pic: Pic, w: number, h: number): Pic =>
  new Pic(Math.min(w, pic.w), Math.min(h, pic.h)).put(pic, 0, 0);
