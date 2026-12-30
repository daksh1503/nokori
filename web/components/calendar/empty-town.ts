import { catSprites } from "@/lib/pixel/sprites";
import { mapPic } from "@/lib/pixel/map";
import { miniSprites } from "@/lib/pixel/people";
import { css, stamp, type Pic } from "@/lib/pixel/px";
import { Road, roadPlanFor } from "@/lib/pixel/road";
import type { Frame, Grid } from "@/lib/pixel/stage";

/*
 * The town before its days are known: the same streets, bare earth, no shops and
 * no signs. When nothing came at all, it is night, every lamp is off, and the
 * student walks along the road with a lantern to look for the days. What the
 * light touches shows its colours of the day.
 */

const ANY_MONDAY = "2026-01-05";
const LAMPS_OFF = -1;
const LIGHT = 30;
/** Dots in a second, and how far the student goes before turning round. */
const PACE = 11;
/** Under the text box, on phones too. */
const LOWEST_ROW = 2;

type Town = { road: Road; dark: HTMLCanvasElement; lit: HTMLCanvasElement };
const towns = new WeakMap<Pic, Town>();

function roadFor({ unit, width, height }: Grid): Road {
  const one = new Road(roadPlanFor({ unit, width }, ANY_MONDAY, 7));
  const rows = Math.ceil(height / one.rowHeight(0));
  return new Road(roadPlanFor({ unit, width }, ANY_MONDAY, rows * 7));
}

const barePic = (road: Road): Pic =>
  mapPic(
    {
      days: road.plots.map(({ date }) => ({
        date,
        past: true,
        today: false,
        room: false,
        vacation: false,
        shops: [],
      })),
      over: [],
      frame: null,
    },
    road,
  );

/** While the days are on their way. */
export function drawBareTown({ g, stage }: Frame, grid: Grid): void {
  const key = `bare${grid.width}x${grid.height}`;
  g.drawImage(
    stage.layer(key, () => barePic(roadFor(grid))),
    0,
    0,
  );
}

/** When they did not come. Below `boxEnd`, a dot of the picture, nothing covers the road. */
export function drawDarkTown({ g, stage, time, still }: Frame, grid: Grid, boxEnd: number): void {
  const pic = stage.pic(`bare${grid.width}x${grid.height}`, () => barePic(roadFor(grid)));
  let town = towns.get(pic);
  if (!town) {
    town = { road: roadFor(grid), dark: pic.draw(1, LAMPS_OFF), lit: pic.draw(0) };
    towns.set(pic, town);
  }
  const { road, dark, lit } = town;
  g.fillStyle = css("ink0");
  g.fillRect(0, 0, grid.width, grid.height);
  g.drawImage(dark, 0, 0);

  const rows = Array.from({ length: road.rows }, (_, r) => r);
  const row = rows.find((r) => road.rowTop(r) > boxEnd) ?? Math.min(LOWEST_ROW, road.rows - 1);
  const y = road.roadY(row);
  const [from, to] = [grid.width * 0.3, grid.width * 0.7];
  const long = to - from;
  const way = still ? long * 0.4 : ((time / 1000) * PACE) % (long * 2);
  const x = Math.round(from + (way < long ? way : long * 2 - way));
  const back = way >= long;

  const flicker = !still && time % 900 > 760 ? 1 : 0;
  const lamp = { x: x + (back ? -4 : 5), y: y - 6 };
  eachLitRun(LIGHT - flicker, (dx, dy, w) => {
    const [a, b] = [Math.round(lamp.x + dx), Math.round(lamp.y + dy)];
    if (a >= 0 && b >= 0) g.drawImage(lit, a, b, w, 1, a, b, w, 1);
  });
  const step = still ? 0 : ((time / 260) | 0) % 2;
  const student = miniSprites()[step]!;
  stamp(g, student, x - (student.w >> 1), y - student.h + 3, 1, 2, back);
  g.fillStyle = css("ink0");
  g.fillRect(lamp.x - 1, lamp.y - 1, 4, 5);
  g.fillStyle = css("lamp0", 1);
  g.fillRect(lamp.x, lamp.y, 2, 3);
  // the cat waits further down the road; its place is lit as the lantern comes by
  const cat = catSprites().sit[time % 3600 < 900 && time > 0 ? 1 : 0]!;
  const catAt = Math.round(grid.width * 0.8);
  stamp(g, cat, catAt, y - cat.h + 3, 1, Math.abs(catAt - lamp.x) < LIGHT ? 1 : 0, true);
}

/** Row by row: a round light whose edge is loose. */
function eachLitRun(radius: number, light: (dx: number, dy: number, width: number) => void): void {
  for (let dy = -radius; dy <= radius; dy++) {
    const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
    const full = Math.floor(half * 0.82);
    light(-full, dy, full * 2 + 1);
    for (let dx = full + 1; dx <= half; dx++) {
      if ((dx + dy) % 2 !== 0) continue;
      light(dx, dy, 1);
      light(-dx, dy, 1);
    }
  }
}
