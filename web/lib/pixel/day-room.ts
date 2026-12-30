/**
 * The lit rooms of the seven houses. At the hours of a shift the student stands
 * behind the counter of that job, in its colour; a finished shift has its shutter
 * down. In the small hours without a shift the student is asleep upstairs.
 */
import { heroSprites } from "./people";
import { Pic, type Placed, colourNumber, jobRamp, once, outline, spr } from "./px";
import { isStore } from "./shop";
import { SPRITE_KEY, puffSprites, sleepLetters } from "./sprites";

export type WorkRoom = {
  width: number;
  high: number;
  color: string;
  letter: string;
  /** The shift is over: the shutter is down. */
  done: boolean;
  /** It came from the night before, or goes on after midnight: open on that side. */
  open?: "top" | "bottom";
};

/** Milliseconds of idle movement; without movement everything stands still. */
type Moment = { time: number; moving: boolean };

const COUNTER = 5;
/** The hidden part of the student below the counter's edge. */
const BEHIND = 3;
const BIG_BUST = { width: 20, height: 21 };
/** What the student needs beside the words, in dots. */
export const PLACE_BESIDE = BIG_BUST.width + 8;
/** A wide counter has something on it. */
const WIDE_COUNTER = 40;

/** The room without the student and the counter. */
export function workRoomPic({ width: w, high: h, color, letter, done, open }: WorkRoom): Pic {
  const p = new Pic(w, h);
  const ramp = jobRamp(color);
  p.rect(0, 0, w, h, "ink0");
  const top = open === "top" ? 0 : 1;
  const foot = open === "bottom" ? h : h - 1;
  p.rect(1, top, w - 2, foot - top, ramp + 1).rect(1, top, 1, foot - top, ramp + 0);
  p.rect(w - 2, top, 1, foot - top, ramp + 2);
  const inner = { x: 3, y: open === "top" ? 0 : 4, w: w - 6, h: 0 };
  inner.h = (open === "bottom" ? h : h - 2) - inner.y;
  if (open !== "top") p.rect(1, 3, w - 2, 1, ramp + 2);
  if (done) paintShutter(p, inner);
  else if (isStore(letter)) paintStore(p, inner);
  else paintKitchen(p, inner);
  if (open === "bottom") p.dither(1, h - 4, w - 2, 4, "ink0", (_u, v) => v * 0.7);
  if (open === "top") p.dither(1, 0, w - 2, 4, "ink0", (_u, v) => 0.7 - v);
  return p;
}

type Box = { x: number; y: number; w: number; h: number };

function paintShutter(p: Pic, { x, y, w, h }: Box): void {
  p.rect(x, y, w, h, "con2");
  for (let b = 2; b < h; b += 3) p.rect(x, y + b, w, 1, "con3");
  p.rect(x + (w >> 1) - 2, y + h - 2, 4, 1, "con4");
}

/** White light, and shelves with goods along the wall. */
function paintStore(p: Pic, { x, y, w, h }: Box): void {
  p.rect(x, y, w, h, "cool0").dither(x, y, w, h, "cool1", (_u, v) => v * 0.6);
  const goods = ["must1", "pink0", "nav0", "grn1", "red0", "wat1"];
  for (let b = 5, k = 0; b < h - 3; b += 6, k++) {
    p.rect(x, y + b, w, 1, "met2");
    for (let a = 1; a < w - 2; a += 4) p.rect(x + a, y + b - 3, 3, 3, goods[(a + k * 2) % 6]!);
  }
}

/** Warm light, slips of the menu under the ceiling and a red lantern. */
function paintKitchen(p: Pic, { x, y, w, h }: Box): void {
  p.rect(x, y, w, h, "win0").dither(x, y, w, h, "win1", (_u, v) => 0.15 + v * 0.7);
  for (let a = 1; a < w - 3; a += 6)
    p.rect(x + a, y, 4, 5, "cloth0").rect(x + a + 1, y + 1, 1, 3, "red1");
  for (let a = 5; a < w; a += 12) p.rect(x + a, y + 5, 1, h - 5, "wood2");
  if (w > 30 && h > 12) {
    p.rect(x + w - 6, y, 5, 8, "ink0")
      .rect(x + w - 5, y + 1, 3, 6, "redl")
      .rect(x + w - 5, y + 3, 3, 1, "must0");
  }
}

/** The counter before the student, with a till or a pot on it. */
function counterPic(width: number, color: string, store: boolean): Pic {
  const above = 7;
  const p = new Pic(width, above + COUNTER);
  const ramp = jobRamp(color);
  p.rect(0, above, width, COUNTER, "ink0").rect(0, above + 1, width, 2, "wood1");
  p.rect(0, above + 3, width, COUNTER - 3, ramp + 2).rect(0, above + 3, width, 1, ramp + 1);
  if (width < WIDE_COUNTER) return p;
  const x = Math.round(width * 0.36);
  if (store) {
    p.rect(x, above - 5, 9, 6, "ink0")
      .rect(x + 1, above - 4, 7, 3, "met1")
      .rect(x + 2, above - 4, 5, 2, "cool3");
    p.rect(x + 1, above - 1, 7, 1, "met3");
  } else {
    p.rect(x - 1, above - 5, 12, 6, "ink0")
      .rect(x, above - 4, 10, 5, "met2")
      .rect(x, above - 4, 10, 1, "met0");
    p.rect(x + 1, above - 3, 2, 3, "met1").rect(x + 1, above - 5, 8, 1, "cloth1");
  }
  return p;
}

const JACKET = { must0: "0", must1: "1", must2: "2", must3: "3" } as const;

/** The student from the shoulders up, in the colour of the job. blink: eyes shut. */
function bustPic(color: string, pose: 0 | 1 | 2, small: boolean): Pic {
  const ramp = jobRamp(color);
  if (small) return smallBust(ramp, pose === 2);
  const whole = heroSprites().front[pose]!;
  const swap = new Map(
    Object.entries(JACKET).map(([from, step]) => [colourNumber(from), colourNumber(ramp + step)]),
  );
  const p = new Pic(whole.w, BIG_BUST.height);
  for (let k = 0; k < p.i.length; k++) p.i[k] = swap.get(whole.i[k]!) ?? whole.i[k]!;
  return p;
}

function smallBust(ramp: string, blink: boolean): Pic {
  const eyes = blink ? "kssssssk" : "ksessesk";
  const text = `..kkkk..\n.kkKkkk.\nkkkkkkkk\nkkskkskk\n${eyes}\n.ssssss.\n..sdds..\n.jjffjj.\njLjjjjJJ`;
  const key = { ...SPRITE_KEY, j: ramp + 1, L: ramp + 0, J: ramp + 2, f: "cloth0" };
  return outline(spr(text, key), "ink0");
}

/** Kept per colour, or every picture would be drawn and coloured anew. */
const kept = new Map<string, Pic>();
function keep(key: string, make: () => Pic): Pic {
  const known = kept.get(key);
  if (known) return known;
  // a student has a handful of jobs; the colour picker of the room can bring more
  if (kept.size > 80) kept.clear();
  const pic = make();
  kept.set(key, pic);
  return pic;
}

/**
 * What stands in front of a room: the student at work and the counter. `label` is
 * the height of the words the student stands below, in dots; null: beside them. A
 * low room has no place for anyone.
 */
export function atWork(
  { width: w, high: h, color, letter, open }: WorkRoom,
  at: { x: number; y: number },
  label: number | null,
  { time, moving }: Moment,
): Placed[] {
  const beside = label === null;
  const top = label ?? 4;
  const counterAt = h - 1 - COUNTER;
  const room = counterAt - top + BEHIND;
  const store = isStore(letter);
  const inside = w - 4;
  const isBig = room >= 17 && inside >= BIG_BUST.width;
  if (room < 10) return [];
  const pose = !moving ? 0 : time % 3700 > 3500 ? 2 : time % 1900 > 1100 ? 1 : 0;
  const bust = keep(`bust|${color}|${pose}|${isBig}`, () => bustPic(color, pose, !isBig));
  const x = beside ? w - bust.w - 5 : (w - bust.w) >> 1;
  // a head is never cut off: what does not fit is behind the counter
  const y = Math.max(top, counterAt + BEHIND - bust.h);
  const visible = counterAt + BEHIND - y;
  const shown =
    visible >= bust.h
      ? bust
      : keep(`cut|${color}|${pose}|${isBig}|${visible}`, () => cutOff(bust, visible));
  const counter = keep(`counter|${color}|${store}|${inside}`, () =>
    counterPic(inside, color, store),
  );
  const things: Placed[] = [
    { pic: shown, x: at.x + x, y: at.y + y },
    { pic: counter, x: at.x + 2, y: at.y + counterAt - (counter.h - COUNTER) },
  ];
  if (!store && inside >= WIDE_COUNTER && beside && moving && open !== "top") {
    // a house that slides in from the left has a place below zero
    const a = (time / 2200 + Math.abs(at.x) * 0.13) % 1;
    const puff = puffSprites()[a < 0.5 ? 0 : 1]![Math.min(2, (a * 3) | 0)]!;
    things.push({
      pic: puff,
      x: at.x + 2 + Math.round(inside * 0.36) + 3,
      y: at.y + counterAt - 8 - a * 6,
    });
  }
  return things;
}

function cutOff(pic: Pic, height: number): Pic {
  return new Pic(pic.w, height).put(pic, 0, 0);
}

// ---- asleep upstairs -------------------------------------------------------------

/** The least height of a bedroom, in dots. */
export const BEDROOM = { least: 14, most: 20 };

/** Moonlight, a futon and the student in it. The quilt is blue: red belongs to the Big Futon. */
export function bedroomPic(w: number, h: number, breath: 0 | 1): Pic {
  const p = new Pic(w, h);
  p.rect(0, 0, w, h, "ink0").rect(1, 1, w - 2, h - 2, "indi2");
  p.dither(1, 1, w - 2, h - 2, "indi3", (_u, v) => 0.15 + v * 0.5);
  const moon = w > 40 ? { x: w - 18, w: 12 } : { x: w - 9, w: 6 };
  p.rect(moon.x, 3, moon.w, 5, "wood5").rect(moon.x + 1, 4, moon.w - 2, 3, "indi4");
  p.rect(moon.x + 2, 4, 2, 2, "lamp0");
  const foot = h - 2;
  p.rect(1, foot, w - 2, 1, "tat1");
  const bed = { x: 2, w: Math.min(w - 4, 34) };
  p.put(sleepingHead(), bed.x, foot - 8);
  const quilt = bed.x + 9;
  const high = 5 + breath;
  const long = bed.x + bed.w - quilt;
  p.rect(quilt, foot - high - 1, long, high + 1, "ink0");
  p.rect(quilt, foot - high, long - 1, high, "wat1").rect(quilt, foot - high, long - 1, 1, "wat0");
  p.rect(quilt, foot - high, 2, high, "cloth0").dither(
    quilt + 2,
    foot - high + 1,
    long - 3,
    high - 1,
    "wat2",
    0.35,
  );
  p.lamp.fill(0.7);
  return p;
}

const sleepingHead = /* @__PURE__ */ once(() =>
  outline(spr(`.kkkkk..\nkkKkkkk.\nkkkkssk.\nkkkssOOs\nkkksssss\nwwwwssdw`, SPRITE_KEY), "ink0"),
);

/** The letters over the sleeper. */
export function sleepLettersAt(x: number, y: number, { time, moving }: Moment): Placed[] {
  const a = (time % 2800) / 2800;
  if (!moving || a > 0.8) return [];
  return [{ pic: sleepLetters()[a < 0.4 ? 1 : 0]!, x: x + 10 + a * 4, y: y - a * 5 }];
}

export const breathOf = ({ time, moving }: Moment): 0 | 1 => (moving && time % 2800 > 1500 ? 1 : 0);
