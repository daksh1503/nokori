/** The student's room, where every setting is a thing. Drawing only: it knows no limits. */
import { plumJarPic } from "@/lib/pixel/extra";
import { drawableLetter } from "@/lib/pixel/glyphs";
import type { RoomJob } from "@/lib/pixel/model";
import { heroSprites } from "@/lib/pixel/people";
import { Pic, jobRamp, once, outline, stamp } from "@/lib/pixel/px";
import {
  heatedTable,
  lawBookPic,
  monthPic,
  pendantLamp,
  roomCorridor,
  roomLeft,
  roomPic,
  tangerines,
} from "@/lib/pixel/room";
import { clockPic } from "@/lib/pixel/shop";
import { catSprites, puffSprites } from "@/lib/pixel/sprites";
import type { Frame, Hero } from "@/lib/pixel/stage";

import type { RoomFacts } from "./room-facts";
import { ROOM_WIDTH, type Thing } from "./things";

/** Where the student sits, and where the way out is. */
export const SEAT = 68;
export const AT_DOOR = 101;
export const DOOR_POINT = { x: 110, y: 126 };

/** Half an hour of safety buffer for a plum; the jar holds twelve. */
const MINUTES_A_PLUM = 30;
const jars = new Map<number, () => Pic>();

/**
 * The jar for a safety buffer: always the same function for the same number of
 * plums. Null: the buffer is not known, so a cloth lies over the jar.
 */
export function jarFor(bufferMinutes: number | null): () => Pic {
  if (bufferMinutes === null) return coveredJar;
  const plums = Math.max(0, Math.min(12, Math.round(bufferMinutes / MINUTES_A_PLUM)));
  const jar = jars.get(plums) ?? once(() => plumJarPic(plums));
  jars.set(plums, jar);
  return jar;
}

/** The jar under a cloth: only its foot is seen. */
const coveredJar = /* @__PURE__ */ once(() => {
  const p = new Pic(26, 30);
  p.rect(3, 24, 20, 5, "cool1").rect(3, 28, 20, 1, "cool3").rect(5, 0, 16, 3, "enam1");
  for (let y = 2; y < 25; y++) {
    const inset = Math.max(0, 5 - y);
    p.rect(inset, y, 26 - inset * 2, 1, "enam2");
  }
  p.dither(14, 2, 12, 23, "enam3", (u) => u * 0.8).rect(5, 2, 2, 20, "enam1");
  for (let x = 0; x < 26; x += 4) p.rect(x, 25, 2, 1, "enam2");
  return outline(p, "ink0");
});

/** The thing somebody touched last, and when. */
export type Poke = { thing: Thing; at: number } | null;

export type RoomPicture = RoomFacts & {
  width: number;
  height: number;
  /** Left edge of the room's 130 dots on the canvas. */
  left: number;
  /** 0 to 1439, and since when the hands are on their way there. */
  clock: WallClock;
  poke: Poke;
  hero: Hero;
};

/** Where the hands were, where they go, and when they began. */
export type WallClock = { from: number; to: number; at: number };
/** So long the hands take to another time zone. */
export const TURN_MS = 900;
const HALF_DAY = 720;

/** The minute the hands show while they turn, the short way round. `done` is 0 to 1. */
export function handsAt({ from, to }: WallClock, done: number): number {
  const way = ((((to - from) % 1440) + 1440 + HALF_DAY) % 1440) - HALF_DAY;
  if (done >= 1) return to;
  // in steps of five minutes: a turn is not a hundred drawings
  const at = Math.round((from + way * done) / 5) * 5;
  return ((at % 1440) + 1440) % 1440;
}

/** The same clock while the time is the same; else it begins to turn from where it stands. */
export function turnClock(clock: WallClock | null, minute: number, now: number): WallClock {
  if (!clock) return { from: minute, to: minute, at: now };
  if (clock.to === minute) return clock;
  const done = Math.min(1, (now - clock.at) / TURN_MS);
  return { from: handsAt(clock, done), to: minute, at: now };
}

const WOBBLE = [0, -2, 1, -1, 1, 0];
const WOBBLE_STEP_MS = 70;
/** So long a thing wobbles that was opened, or closed again: there the student left off. */
export const POKE_MS = WOBBLE.length * WOBBLE_STEP_MS;

export function drawRoom(frame: Frame, room: RoomPicture): void {
  const { g, stage, night, time, still } = frame;
  const { left, jobs, hero } = room;
  const flat = flatFor(room);
  const back = stage.layer(`flat${flat.width}x${room.height}|${room.permit}`, () =>
    flatPic(flat.width, room),
  );
  g.drawImage(back, left - flat.left, 0);

  const poked = (thing: Thing): number => {
    if (still || room.poke?.thing !== thing) return 0;
    return WOBBLE[((frame.now - room.poke.at) / WOBBLE_STEP_MS) | 0] ?? 0;
  };
  const put = (pic: Pic, x: number, y: number) => stamp(g, pic, left + x, y, night, 2);

  put(pendantLamp(), 45 + Math.round(Math.sin(time / 1300) * 0.7) + poked("light"), 0);
  const minuteOfDay = handsAt(room.clock, stage.progress(room.clock.at, TURN_MS));
  const dark = night >= 0.5;
  const clock = stage.pic(`clock${minuteOfDay}|${dark}`, () => clockPic(minuteOfDay, dark));
  stamp(g, clock, left + 27 + poked("timezone"), 104, 0);

  put(
    stage.pic(`book${room.book}`, () => lawBookPic(room.book)),
    3 + poked("limits"),
    104,
  );
  const page = JSON.stringify(room.page);
  const sheet = stage.pic(page, () => monthPic(room.page));
  stamp(g, sheet, left + 60 + poked("vacations"), 80, night * WALL_NIGHT);

  hangUniforms(g, jobs, left + RAIL_X + poked("jobs"), night * WALL_NIGHT);

  drawStudent(frame, hero, left);
  put(heatedTable(), 28, 176);
  const jar = jarFor(room.bufferMinutes)();
  put(jar, 32 + poked("buffer"), 177 - jar.h);
  put(tangerines(), 90, 170);
  const asleep = time % 3400 > 1900 ? 1 : 0;
  put(catSprites().loaf[asleep], 70, 206 - Math.abs(poked("movement")));

  if (!still) {
    drawSteam(frame, left);
    stage.particles.draw(g, night);
  }
}

/** Two little clouds that rise from the kettle, one after the other. */
function drawSteam({ g, night, time }: Frame, left: number): void {
  for (const lag of [0, 0.5]) {
    const age = (time / 2400 + lag) % 1;
    if (age > 0.8) continue;
    const size = age < 0.3 ? 0 : age < 0.55 ? 1 : 2;
    const sway = Math.sin(age * 5 + lag * 2) * 2;
    stamp(g, puffSprites()[age < 0.5 ? 0 : 1][size], left + 14 + sway, 181 - age * 15, night, 2);
  }
}

function drawStudent({ g, night, time }: Frame, hero: Hero, left: number): void {
  if (hero.act === "sit") {
    const poses = heroSprites();
    const blinks = time % 5200 > 4900;
    const breath = time % 2000 > 1200 ? 1 : 0;
    stamp(g, blinks ? poses.front[2] : poses.sitUp[0], left + SEAT, 152 + breath, night, 2);
    return;
  }
  const pic = hero.sprite(time);
  stamp(g, pic, left + hero.x, 178 - pic.h, night, 2);
}

// ---- the picture behind ------------------------------------------------------------------------

/** From this width the rest of the flat is seen: the books on the left, the kitchen on the right. */
const NARROW = 150;
const WHOLE_FLAT = 462;

/** The drawing has its room in the middle; it is made wide enough to reach both edges. */
function flatFor({ width, left }: RoomPicture): { width: number; left: number } {
  const middle = left + ROOM_WIDTH / 2;
  const least = 2 * Math.ceil(Math.max(middle, width - middle));
  const made = least > NARROW ? Math.max(WHOLE_FLAT, least) : least;
  return { width: made, left: roomLeft(made) };
}

function flatPic(width: number, { height, permit }: RoomPicture): Pic {
  const p = roomPic(width, height, [], permit);
  const x = roomLeft(width);
  p.put(chest(), x + 1, 129);
  p.put(frontDoor(), x + 91, 97);
  p.put(satchel(), x + 106, 184);
  p.rect(x + 89, 19, 36, 20, "enam3"); // the figures on the plate are real text
  roomCorridor(p, x);
  p.pool(x + 110, 72, 34, 30, 1.1); // a lamp of its own for the uniforms
  return p;
}

// ---- the uniforms ------------------------------------------------------------------------------

/** So many hang on the rail; a tag beside it counts the others. */
export const MOST_UNIFORMS = 3;
const RAIL_X = 92;
const RAIL_WIDTH = 37;
/** The wall has a lamp: at night job colours and vacation days stay easy to tell. */
const WALL_NIGHT = 0.3;
const uniforms = new Map<string, Pic>();

/** Which jobs hang there: the first ones, and always the one that is in the hand. */
export function onTheRail<T extends { held: boolean }>(jobs: readonly T[]): T[] {
  const first = jobs.slice(0, MOST_UNIFORMS);
  const held = jobs.find((j) => j.held);
  return !held || first.includes(held) ? first : [...first.slice(0, -1), held];
}

function hangUniforms(
  g: CanvasRenderingContext2D,
  jobs: RoomFacts["jobs"],
  x: number,
  night: number,
): void {
  const hung = onTheRail(jobs);
  const width = hung.length > 2 ? 11 : 15;
  hung.forEach((job, k) => {
    const middle = x + ((k + 0.5) * RAIL_WIDTH) / Math.max(2, hung.length);
    stamp(g, uniformFor(job, width), middle - width / 2 - 1, 58, night);
  });
}

function uniformFor(job: RoomJob, width: number): Pic {
  const key = `${job.color}${job.letter}${width}`;
  const pic = uniforms.get(key) ?? uniform(job, width);
  uniforms.set(key, pic);
  return pic;
}

/** A uniform on a hanger, with the first letter of the job on its chest. An odd width. */
function uniform({ color, letter }: RoomJob, width: number): Pic {
  const cloth = jobRamp(color);
  const p = new Pic(width, 30);
  const middle = (width - 1) / 2;
  p.rect(middle, 0, 1, 3, "met1").rect(middle - 3, 3, 7, 1, "met2");
  p.rect(2, 4, width - 4, 25, cloth + 1).rect(2, 4, 2, 25, cloth + 0);
  p.rect(0, 6, 2, 9, cloth + 0).rect(width - 2, 6, 2, 9, cloth + 2);
  p.rect(width - 4, 5, 2, 24, cloth + 2).rect(middle - 1, 4, 3, 2, "wall2");
  p.rect(middle - 2, 8, 5, 7, "cloth0").tiny(drawableLetter(letter), middle - 1, 9, "ink0");
  return outline(p, "ink0");
}

/** A low chest of drawers under the window. */
const chest = /* @__PURE__ */ once(() => {
  const p = new Pic(51, 35);
  p.rect(0, 0, 51, 4, "wood1").rect(0, 0, 51, 1, "wood0").rect(0, 4, 51, 1, "wood4");
  p.rect(1, 5, 49, 28, "wood2").rect(1, 33, 5, 2, "wood5").rect(45, 33, 5, 2, "wood5");
  for (const y of [7, 20]) {
    for (const x of [3, 27]) {
      p.box(x, y, 21, 11, "wood4").rect(x + 1, y + 1, 19, 1, "wood1");
      p.rect(x + 8, y + 5, 5, 2, "must1").rect(x + 8, y + 6, 5, 1, "must3");
    }
  }
  p.dither(38, 5, 12, 28, "wood3", (u) => u * 0.6);
  return outline(p, "ink0");
});

/** A small padlock, for what the law has fixed. */
export const lockPic = /* @__PURE__ */ once(() => {
  const p = new Pic(8, 9);
  p.box(1, 0, 6, 6, "met1").rect(0, 4, 8, 5, "must1").rect(0, 4, 8, 1, "must0");
  p.rect(0, 8, 8, 1, "must3").rect(3, 5, 2, 2, "ink0");
  return outline(p, "ink0");
});

/** The door to the street, with a pane of glass, shoes and a mat. */
const frontDoor = /* @__PURE__ */ once(() => {
  const p = new Pic(36, 56);
  p.rect(0, 0, 36, 53, "wood4").rect(0, 0, 36, 1, "wood2").rect(0, 0, 1, 53, "wood3");
  p.rect(3, 3, 30, 50, "cor2").rect(3, 3, 30, 1, "cor0").rect(3, 3, 1, 50, "cor1");
  p.dither(20, 4, 13, 49, "cor3", (u) => u * 0.7);
  p.box(8, 8, 20, 18, "ink0").rect(9, 9, 18, 16, "win1").rect(17, 9, 2, 16, "cor3");
  p.dither(9, 9, 18, 16, "win0", (u, v) => 1 - v - u * 0.4);
  p.rect(27, 30, 3, 6, "must1").rect(27, 35, 3, 1, "must3").rect(8, 30, 13, 3, "cor3");
  p.rect(1, 53, 34, 3, "con2").rect(1, 53, 34, 1, "con0");
  p.rect(6, 50, 5, 3, "red1").rect(12, 50, 5, 3, "red1").rect(6, 50, 5, 1, "red0");
  return outline(p, "ink0");
});

/** The student's own bag, with a name tag on it. */
const satchel = /* @__PURE__ */ once(() => {
  const p = new Pic(21, 24);
  p.rect(7, 0, 7, 1, "must3").rect(6, 1, 1, 3, "must3").rect(14, 1, 1, 3, "must3");
  p.rect(1, 3, 19, 21, "must2").rect(0, 5, 21, 17, "must2").rect(1, 4, 2, 18, "must1");
  p.rect(1, 4, 19, 10, "must1").rect(2, 4, 17, 1, "must0").rect(1, 13, 19, 1, "must3");
  p.rect(9, 12, 3, 4, "met1").rect(9, 15, 3, 1, "met3");
  p.rect(4, 17, 13, 5, "cloth0").rect(6, 19, 8, 1, "ink1").rect(18, 6, 2, 16, "must3");
  return outline(p, "ink0");
});
