import { Pic, seeded, stamp } from "@/lib/pixel/px";
import { catSprites, sparrowSprites } from "@/lib/pixel/sprites";
import type { Frame, Grid } from "@/lib/pixel/stage";
import { farTownPic, roofTiles, skyPic } from "@/lib/pixel/town";

/*
 * The notice board from close by. Its tiled roof stands above the text box,
 * whose wooden frame is the board's own; inside it is cork.
 */

/** Height of the drawing over the board, in dots. */
export const ROOF_SCENE_HEIGHT = 34;
const ROOF_HEIGHT = 15;
const ROOF_TOP = ROOF_SCENE_HEIGHT - ROOF_HEIGHT - 3;
const SPARROW_HOP_MS = 5200;

function roofPic(width: number): Pic {
  const p = new Pic(width, ROOF_HEIGHT + 3);
  roofTiles(p, 0, 1, width, ROOF_HEIGHT - 1);
  p.rect(0, 0, width, 1, "ink0").rect(0, 1, width, 1, "tile0");
  p.rect(0, ROOF_HEIGHT, width, 1, "tile4").rect(0, ROOF_HEIGHT + 1, width, 2, "wood5");
  return p;
}

/** The sky, the town far off, the roof, the cat asleep on it and a sparrow. */
export function drawBoardRoof({ g, stage, night, time }: Frame, { width: W }: Grid): void {
  g.drawImage(
    stage.layer(`sky${W}`, () => skyPic(W, ROOF_SCENE_HEIGHT, 80)),
    0,
    0,
  );
  const far = stage.layer("far", farTownPic);
  for (let x = -75; x < W; x += far.width) g.drawImage(far, x, ROOF_TOP - 50);
  g.drawImage(
    stage.layer(`roof${W}`, () => roofPic(W)),
    0,
    ROOF_TOP,
  );
  const cat = catSprites().loaf[time % 3400 > 1900 ? 1 : 0]!;
  stamp(g, cat, 10, ROOF_TOP - cat.h + 2, night, 1);
  drawSparrow(g, W, time, night);
}

/** It sits, picks, and now and then hops to its other place. */
function drawSparrow(g: CanvasRenderingContext2D, W: number, time: number, night: number): void {
  const round = Math.floor(time / SPARROW_HOP_MS);
  const t = time % SPARROW_HOP_MS;
  const places = [W - 36, W - 20];
  const from = places[round % 2]!;
  const to = places[(round + 1) % 2]!;
  const hop = Math.max(0, Math.min(1, (t - (SPARROW_HOP_MS - 360)) / 360));
  const picks = hop === 0 && t % 1700 > 1450;
  const pic = sparrowSprites()[picks ? 1 : 0]!;
  const x = from + (to - from) * hop;
  const y = ROOF_TOP - pic.h + 1 - Math.sin(hop * Math.PI) * 6;
  stamp(g, pic, x, y, night, 2, to < from);
}

/** A piece of cork that repeats in both directions. */
export function corkTile(): Pic {
  const size = 64;
  const p = new Pic(size, size);
  const random = seeded(51);
  p.rect(0, 0, size, size, "ceder2").dither(0, 0, size, size, "ceder1", 0.3);
  for (let k = 0; k < (size * size) / 26; k++)
    p.dot(random() * size, random() * size, random() < 0.5 ? "ceder3" : "wood0");
  p.lamp.fill(1);
  return p;
}
