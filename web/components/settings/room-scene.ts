/** The student's room, where every setting is a thing. Drawing only: it knows no limits. */
import { plumJarPic } from "@/lib/pixel/extra";
import { drawableLetter } from "@/lib/pixel/glyphs";
import type { RoomJob } from "@/lib/pixel/model";
import { heroSprites } from "@/lib/pixel/people";
import { Pic, jobRamp, once, outline, stamp } from "@/lib/pixel/px";
import { heatedTable, pendantLamp, roomLeft, roomPic, tangerines } from "@/lib/pixel/room";
import { clockPic } from "@/lib/pixel/shop";
import { catSprites, puffSprites } from "@/lib/pixel/sprites";
import type { Frame, Hero } from "@/lib/pixel/stage";

export const ROOM_WIDTH = 130;
export const ROOM_HEIGHT = 226;

export type Thing =
  | "light"
  | "law"
  | "permit"
  | "vacations"
  | "jobs"
  | "timezone"
  | "limits"
  | "leave"
  | "buffer"
  | "movement"
  | "name";

/** Where each thing stands, in dots from the left edge of the room, and the middle of its sign. */
export const THINGS: Record<
  Thing,
  { x: number; y: number; w: number; h: number; sign: { x: number; y: number } }
> = {
  light: { x: 44, y: 22, w: 36, h: 24, sign: { x: 62, y: 38 } },
  law: { x: 86, y: 15, w: 42, h: 36, sign: { x: 107, y: 42 } },
  permit: { x: 58, y: 56, w: 28, h: 24, sign: { x: 72, y: 73 } },
  vacations: { x: 59, y: 81, w: 26, h: 38, sign: { x: 72, y: 109 } },
  jobs: { x: 90, y: 57, w: 39, h: 38, sign: { x: 110, y: 86 } },
  timezone: { x: 27, y: 104, w: 25, h: 31, sign: { x: 39, y: 127 } },
  limits: { x: 1, y: 107, w: 25, h: 40, sign: { x: 2, y: 138 } },
  leave: { x: 92, y: 98, w: 36, h: 55, sign: { x: 110, y: 138 } },
  buffer: { x: 31, y: 146, w: 28, h: 36, sign: { x: 45, y: 173 } },
  movement: { x: 66, y: 200, w: 26, h: 24, sign: { x: 79, y: 215 } },
  name: { x: 105, y: 183, w: 25, h: 36, sign: { x: 128, y: 208 } },
};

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

export type RoomFacts = {
  jobs: readonly RoomJob[];
  permit: boolean;
  /** A vacation is written down: its days are yellow on the calendar page. */
  vacation: boolean;
  /** Null while it is not known. */
  bufferMinutes: number | null;
  /** The wall clock, 0 to 1439. */
  minuteOfDay: number;
};

/** The thing somebody touched last, and when. */
export type Poke = { thing: Thing; at: number } | null;

export type RoomPicture = RoomFacts & {
  width: number;
  height: number;
  /** Left edge of the room's 130 dots on the canvas. */
  left: number;
  poke: Poke;
  hero: Hero;
};

const WOBBLE = [0, -2, 1, -1, 1, 0];
const WOBBLE_STEP_MS = 70;
/** So long a thing wobbles that was opened, or closed again: there the student left off. */
export const POKE_MS = WOBBLE.length * WOBBLE_STEP_MS;

export function drawRoom(frame: Frame, room: RoomPicture): void {
  const { g, stage, night, time, still } = frame;
  const { left, jobs, permit, vacation, hero } = room;
  const flat = flatFor(room);
  const back = stage.layer(`flat${flat.width}x${room.height}|${permit}|${vacation}`, () =>
    flatPic(flat.width, room),
  );
  g.drawImage(back, left - flat.left, 0);

  const poked = (thing: Thing): number => {
    if (still || room.poke?.thing !== thing) return 0;
    return WOBBLE[((frame.now - room.poke.at) / WOBBLE_STEP_MS) | 0] ?? 0;
  };
  const put = (pic: Pic, x: number, y: number) => stamp(g, pic, left + x, y, night, 2);

  put(pendantLamp(), 45 + Math.round(Math.sin(time / 1300) * 0.7) + poked("light"), 0);
  const { minuteOfDay } = room;
  const dark = night >= 0.5;
  const clock = stage.pic(`clock${minuteOfDay}|${dark}`, () => clockPic(minuteOfDay, dark));
  stamp(g, clock, left + 27 + poked("timezone"), 104, 0);

  hangUniforms(g, jobs, left + RAIL_X + poked("jobs"), night * RAIL_NIGHT);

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

function flatPic(width: number, { height, permit, vacation }: RoomPicture): Pic {
  const p = roomPic(width, height, [], permit);
  const x = roomLeft(width);
  p.put(chest(), x + 1, 129).put(lawBook(), x + 3, 108);
  p.put(calendarPage(vacation), x + 60, 81);
  p.put(frontDoor(), x + 91, 97);
  p.put(satchel(), x + 106, 184);
  p.rect(x + 89, 19, 36, 20, "enam3"); // the figures on the plate are real text
  moreMats(p, x);
  p.pool(x + 110, 72, 34, 30, 1.1); // a lamp of its own for the uniforms
  return p;
}

/** Under the drawn part of the floor the mats go on, on screens that are that tall. */
function moreMats(p: Pic, x: number): void {
  const lastEdge = 254;
  const depth = 46;
  for (let row = 0; lastEdge + row * depth < p.h; row++) {
    const y = lastEdge + row * depth;
    if (row > 0) p.rect(0, y, p.w, 2, "tat3");
    const seam = x + (row % 2 ? 26 : 98);
    p.rect(seam, y + 2, 2, depth - 2, "tat3").rect(seam - 178, y + 2, 2, depth - 2, "tat3");
    p.rect(seam + 178, y + 2, 2, depth - 2, "tat3");
  }
}

// ---- the uniforms ------------------------------------------------------------------------------

/** So many hang on the rail; a tag beside it counts the others. */
export const MOST_UNIFORMS = 3;
const RAIL_X = 92;
const RAIL_WIDTH = 37;
/** The rail has a lamp: at night the job colours stay the ones the student chose. */
const RAIL_NIGHT = 0.3;
const uniforms = new Map<string, Pic>();

function hangUniforms(
  g: CanvasRenderingContext2D,
  jobs: readonly RoomJob[],
  x: number,
  night: number,
): void {
  const hung = jobs.slice(0, MOST_UNIFORMS);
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

/** The thick book of the limits, standing on the chest with a red ribbon in it. */
const lawBook = /* @__PURE__ */ once(() => {
  const p = new Pic(20, 21);
  p.rect(0, 0, 17, 21, "enam2").rect(0, 0, 3, 21, "enam3").rect(3, 0, 14, 1, "enam1");
  p.rect(17, 1, 3, 19, "cloth1").rect(18, 1, 1, 19, "cloth2").rect(17, 20, 3, 1, "enam3");
  p.box(5, 3, 10, 14, "must1").rect(7, 6, 6, 1, "must0").rect(7, 8, 6, 1, "must0");
  p.rect(9, 11, 2, 4, "must0").rect(8, 12, 4, 2, "must0");
  p.rect(12, 17, 2, 4, "red1").rect(0, 4, 3, 1, "must1").rect(0, 16, 3, 1, "must1");
  return outline(p, "ink0");
});

/** A calendar page: a field in flower above, the days of the vacation in yellow below. */
function calendarPage(vacation: boolean): Pic {
  const p = new Pic(22, 29);
  p.rect(0, 0, 22, 29, "cloth0").rect(0, 0, 22, 2, "red1").rect(0, 0, 22, 1, "red0");
  p.rect(2, 3, 18, 6, "wat0").rect(2, 9, 18, 5, "grn1").rect(14, 4, 3, 3, "must0");
  p.dither(2, 9, 18, 5, "nano0", (u, v) => 0.25 + v * 0.7);
  for (let day = 0; day < 24; day++) {
    const x = 2 + (day % 6) * 3;
    const y = 16 + ((day / 6) | 0) * 3;
    p.rect(x, y, 2, 2, vacation && day > 8 && day < 20 ? "nano1" : "met1");
  }
  return outline(p, "ink0");
}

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
