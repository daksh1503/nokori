/**
 * The seven houses of "7 days". A house is one day: its wall is 24 hours high, from
 * midnight under the roof to midnight over the door. Every weekday has a house of
 * its own, so the same day always looks the same. Snow, grass or bare earth say what
 * the town map says with them. The rooms of the shifts are in day-room.ts.
 */
import { groundInk } from "./map";
import { Pic, ditherStep, seeded, type Ink } from "./px";
import { SHAPED_ROOFS, snowCap } from "./day-roof";
import { corrugated, planks, plantPot, windowPane } from "./town";

/** The parts of a house from top to bottom, in dots. */
export type HouseShape = {
  width: number;
  roof: number;
  /** The 24 hours. */
  high: number;
  /** The floor with the door, under the hours. */
  floor: number;
  /** The ground before the house. */
  front: number;
};

/** What is known of the day: time left, none, or nothing (a past day, or hours being counted). */
export type HouseGround = "grass" | "flowers" | "snow" | "bare";

export const isWideHouse = (width: number): boolean => width > 40;
/** From the edge of the plot to the wall: the eaves reach over it. */
export const wallInset = (width: number): number => (isWideHouse(width) ? 4 : 1);
/** The middle of the door, where the plate of the day hangs. */
export const doorAt = (width: number): number =>
  isWideHouse(width) ? Math.round(width * 0.3) : width >> 1;

type Wall = { p: Pic; x: number; y: number; w: number; h: number };
type HouseStyle = {
  wall: (at: Wall) => void;
  /** Lines between the floors, and the darker one every six hours. */
  beam: Ink;
  strong: Ink;
  frame: string;
  door: Ink;
  lintel: [Ink, Ink];
  balconies: readonly number[];
  washing: boolean;
  things: "pots" | "cooler" | "pipes" | "none";
};

function plaster({ p, x, y, w, h }: Wall): void {
  p.rect(x, y, w, h, "pla1").dither(x, y, w, h, "pla2", (u) => 0.08 + (u > 0.72 ? 0.36 : 0));
  p.rect(x, y, 2, h, "wood3").rect(x + w - 2, y, 2, h, "wood4");
}
function iron({ p, x, y, w, h }: Wall): void {
  corrugated(p, x, y, w, h);
  p.dither(x, y, w, h, "con1", 0.42).dither(x, y, w, h, "cor2", (u) => (u > 0.75 ? 0.3 : 0));
}
function wood({ p, x, y, w, h }: Wall): void {
  planks(p, x, y, w, h, 2, 4);
}
function concrete({ p, x, y, w, h }: Wall): void {
  p.rect(x, y, w, h, "con1").dither(x, y, w, h, "con2", (u) => 0.1 + (u > 0.7 ? 0.4 : 0));
}
function tiles({ p, x, y, w, h }: Wall): void {
  p.rect(x, y, w, h, "wall0");
  for (let b = 0; b < h; b += 3) {
    p.rect(x, y + b, w, 1, "wall1");
    for (let a = (b / 3) % 2 ? 3 : 0; a < w; a += 6) p.rect(x + a, y + b, 1, 3, "wall1");
  }
  p.dither(x, y, w, h, "wall2", (u) => (u > 0.75 ? 0.4 : 0));
}
function boards({ p, x, y, w, h }: Wall): void {
  p.rect(x, y, w, h, "cloth1");
  for (let b = 3; b < h; b += 4) p.rect(x, y + b, w, 1, "cloth2");
  p.dither(x, y, w, h, "cloth2", (u) => (u > 0.75 ? 0.4 : 0));
}
function slate({ p, x, y, w, h }: Wall): void {
  p.rect(x, y, w, h, "met1").dither(x, y, w, h, "met2", (u) => 0.12 + (u > 0.72 ? 0.4 : 0));
  for (let a = 5; a < w; a += 6) p.rect(x + a, y, 1, h, "met2");
}

/** Monday to Sunday. */
const STYLES: readonly HouseStyle[] = [
  {
    wall: plaster,
    beam: "pla3",
    strong: "wood4",
    frame: "wood4",
    door: "rust1",
    lintel: ["tile1", "tile3"],
    balconies: [4],
    washing: false,
    things: "pots",
  },
  {
    wall: iron,
    beam: "con3",
    strong: "cor3",
    frame: "met3",
    door: "nav1",
    lintel: ["con0", "con3"],
    balconies: [2, 4, 6],
    washing: true,
    things: "cooler",
  },
  {
    wall: wood,
    beam: "wood4",
    strong: "wood5",
    frame: "wood5",
    door: "wood1",
    lintel: ["rust0", "rust1"],
    balconies: [],
    washing: false,
    things: "pots",
  },
  {
    wall: concrete,
    beam: "con2",
    strong: "con4",
    frame: "con4",
    door: "met3",
    lintel: ["con0", "con4"],
    balconies: [1, 2, 3, 4, 5, 6],
    washing: true,
    things: "cooler",
  },
  {
    wall: tiles,
    beam: "wall2",
    strong: "wood3",
    frame: "wood3",
    door: "indi1",
    lintel: ["tile1", "tile3"],
    balconies: [],
    washing: false,
    things: "pipes",
  },
  {
    wall: boards,
    beam: "cloth2",
    strong: "met3",
    frame: "nav1",
    door: "grn3",
    lintel: ["nav0", "nav2"],
    balconies: [3, 5],
    washing: false,
    things: "pots",
  },
  {
    wall: slate,
    beam: "met2",
    strong: "met4",
    frame: "cloth1",
    door: "ceder2",
    lintel: ["cloth0", "cloth2"],
    balconies: [2, 5],
    washing: true,
    things: "pipes",
  },
];

/** Three hours are one floor. */
const FLOORS = 8;

/** The house of a weekday (0 is Monday) without its rooms, on its own piece of ground. */
export function dayHousePic(shape: HouseShape, weekday: number, ground: HouseGround): Pic {
  const { width: w, roof, high, floor, front } = shape;
  const style = STYLES[weekday]!;
  const p = new Pic(w, roof + high + floor + front);
  const inset = wallInset(w);
  const wall = { p, x: inset + 1, y: roof, w: w - inset * 2 - 2, h: high + floor };
  p.rect(inset, roof, w - inset * 2, wall.h, "ink0");
  style.wall(wall);
  p.lamp.fill(0.42);
  for (let n = 0; n < FLOORS; n++) storey(shape, style, wall, n, weekday);
  // the eaves of two wide houses do not touch
  const gap = isWideHouse(w) ? 1 : 0;
  const top = new Pic(w - gap * 2, roof);
  SHAPED_ROOFS[weekday]!(top, top.w, roof);
  p.put(top, gap, 0);
  p.shade(inset, roof, w - inset * 2, 3, 0.4);
  if (ground === "snow") snowCap(p, roof, weekday);
  groundFloor(shape, style, wall, weekday);
  frontGarden(shape, p, ground, weekday);
  return p;
}

const floorTop = ({ roof, high }: HouseShape, n: number): number =>
  roof + Math.round((n / FLOORS) * high);

function storey(shape: HouseShape, style: HouseStyle, wall: Wall, n: number, day: number): void {
  const { p, x, w } = wall;
  const y = floorTop(shape, n);
  const h = floorTop(shape, n + 1) - y;
  if (n) p.rect(x, y, w, 1, n % 2 ? style.beam : style.strong);
  if (h < 9) return;
  const isWide = isWideHouse(shape.width);
  const size = { w: isWide ? 13 : 8, h: Math.min(isWide ? 11 : 9, h - 4) };
  const top = y + 1 + ((h - size.h) >> 1);
  const middles = isWide ? [0.27, 0.73] : [0.5];
  middles.forEach((at, k) => {
    const left = x + Math.round(w * at) - (size.w >> 1);
    houseWindow(p, left, top, size, style.frame, (n * 3 + k * 5 + day) % 7);
  });
  if (isWide && h > 13) smallThings(wall, style, y, h, n, day);
  if (style.balconies.includes(n) && h > 13) balcony(wall, y + h, style.washing, n + day);
}

/** A window with nobody at home: dark glass. look: curtains, blinds, a cat, a plant, or nothing. */
function houseWindow(
  p: Pic,
  x: number,
  y: number,
  { w, h }: { w: number; h: number },
  frame: string,
  look: number,
): void {
  windowPane(p, x, y, w, h, false, frame);
  const [ix, iy, iw, ih] = [x + 1, y + 1, w - 2, h - 2];
  if (look === 1 || look === 4)
    p.rect(ix, iy, 2, ih, "cloth1").rect(ix + iw - 2, iy, 2, ih, "cloth1");
  if (look === 2) for (let b = 0; b < ih - 1; b += 2) p.rect(ix, iy + b, iw, 1, "met1");
  if (look === 3 && ih > 5) {
    p.rect(ix + 1, iy + ih - 4, 4, 4, "cat0").rect(ix + 1, iy + ih - 5, 1, 1, "cat2");
    p.rect(ix + 4, iy + ih - 5, 1, 1, "cat2").rect(ix + 3, iy + ih - 4, 2, 2, "cat2");
  }
  if (look === 5)
    p.rect(ix + 1, iy + ih - 3, 3, 2, "grn2").rect(ix + 1, iy + ih - 1, 3, 1, "rust1");
  p.rect(x + (w >> 1), iy, 1, ih, frame).rect(x - 1, y + h, w + 2, 1, "con0");
}

/** Between the windows of a wide house: a cooler, pots on a shelf, or a pipe. */
function smallThings(
  { p, x, w }: Wall,
  { things }: HouseStyle,
  y: number,
  h: number,
  n: number,
  day: number,
): void {
  const mid = x + (w >> 1);
  const foot = y + h - 2;
  if (things === "cooler" && (n + day) % 2) {
    p.rect(mid - 5, foot - 8, 11, 8, "con4").rect(mid - 4, foot - 7, 9, 6, "met0");
    p.rect(mid - 3, foot - 6, 4, 4, "met2").rect(mid + 2, foot - 5, 2, 1, "met3");
  }
  if (things === "pots" && (n + day) % 3 === 0) {
    p.rect(mid - 6, foot - 1, 13, 1, "wood4");
    for (const a of [-5, 0, 4])
      p.rect(mid + a, foot - 4, 3, 3, "rust0").rect(mid + a, foot - 7, 3, 3, a ? "grn2" : "grn1");
  }
  if (things === "pipes") {
    p.rect(mid, y, 2, h, "met3")
      .rect(mid, y, 1, h, "met0")
      .rect(mid - 1, y + 4, 4, 1, "met4");
  }
}

const SHIRTS = ["cloth0", "nav0", "must0", "cloth0", "pink0", "wat0"];

/** A rail along the whole floor, in front of the windows; with washing on some days. */
function balcony({ p, x, w }: Wall, foot: number, washing: boolean, turn: number): void {
  if (washing && turn % 2) {
    p.rect(x + 2, foot - 14, w - 4, 1, "ink1");
    for (let a = 4, k = turn; a < w - 7; a += 7, k++) {
      const ink = SHIRTS[k % SHIRTS.length]!;
      p.rect(x + a, foot - 13, 5, 6, ink).rect(x + a - 1, foot - 13, 7, 2, ink);
    }
  }
  p.rect(x, foot - 7, w, 7, "con2").dither(x, foot - 6, w, 5, "con3", 0.3);
  p.rect(x, foot - 7, w, 1, "con0").rect(x, foot - 1, w, 1, "con4");
  for (let a = 3; a < w; a += 4) p.rect(x + a, foot - 5, 1, 3, "con4");
}

function groundFloor(shape: HouseShape, style: HouseStyle, { p, x, w }: Wall, day: number): void {
  const { width, roof, high, floor } = shape;
  const y = roof + high;
  const foot = y + floor;
  const [light, dark] = style.lintel;
  // a little roof over the door is midnight: here the hours of the day end
  p.rect(0, y, width, 3, "ink0")
    .rect(1, y, width - 2, 1, light)
    .rect(1, y + 1, width - 2, 1, dark);
  p.shade(x, y + 3, w, 2, 0.4);
  p.rect(x, foot - 2, w, 2, "con3");
  const door = { x: doorAt(width) - (isWideHouse(width) ? 7 : 5), w: isWideHouse(width) ? 14 : 10 };
  const top = foot - Math.min(17, floor - 5);
  p.rect(door.x - 1, top - 1, door.w + 2, foot - top + 1, "ink0");
  p.rect(door.x, top, door.w, foot - top, style.door);
  p.rect(door.x + 1, top + 1, door.w - 2, 4, "wof1").rect(
    door.x + 1,
    top + 1,
    door.w - 2,
    1,
    "wof0",
  );
  p.rect(door.x + door.w - 3, top + 9, 1, 2, "met0").rect(door.x, foot - 1, door.w, 1, "con1");
  p.pool(doorAt(width), foot - 8, isWideHouse(width) ? 18 : 11, 18, 1.35);
  if (isWideHouse(width)) besideTheDoor(p, door.x + door.w + 5, x + w - 2, foot, day, style.frame);
}

/** Letter box, lamp, window and what else stands before a wide house. */
function besideTheDoor(
  p: Pic,
  from: number,
  to: number,
  foot: number,
  day: number,
  frame: string,
): void {
  p.rect(from, foot - 13, 5, 6, "ink0")
    .rect(from + 1, foot - 12, 3, 4, "red1")
    .rect(from + 1, foot - 11, 3, 1, "ink0");
  const x = from + 9;
  if (to - x > 13) windowPane(p, x, foot - 16, Math.min(16, to - x), 9, false, frame);
  if (day % 3 === 0) plantPot(p, to - 12, foot + 2, 6);
}

/** The strip of ground before the door. It meets the one of the next house. */
function frontGarden(shape: HouseShape, p: Pic, ground: HouseGround, day: number): void {
  const { width: w, roof, high, floor, front } = shape;
  const y0 = roof + high + floor;
  const random = seeded(day * 17 + 5);
  const facts = { past: ground === "bare", room: ground === "grass" || ground === "flowers" };
  for (let x = 0; x < w; x++) {
    const top = y0 - 1 - Math.round(0.7 + 0.8 * Math.sin((x / w) * Math.PI * 4));
    for (let y = top; y < y0 + front; y++) {
      p.dot(x, y, groundInk(facts, random(), y === top, y >= y0 + front - 2));
      p.sun[y * w + x] = 2;
    }
  }
  if (!facts.room) return;
  for (let k = 0; k < w * (ground === "flowers" ? 1.1 : 0.35); k++) {
    const x = (random() * (w - 2)) | 0;
    const y = y0 + ((random() * (front - 3)) | 0);
    if (ground === "flowers") p.rect(x, y, 2, 1, "nano0").dot(x, y + 1, "nano2");
    else p.rect(x, y - 1, 1, 2, "grn2");
  }
}

/** The places of the whole picture, in dots from its top. */
export type WeekStreet = {
  width: number;
  height: number;
  /** Midnight at the top, and how high the 24 hours are. */
  first: number;
  high: number;
  /** Where the road begins. */
  road: number;
};

/** The sky behind the houses runs like their hours: night, dawn, noon, evening, night. Below lies the road. */
export function weekStreetPic({ width: W, height: H, first, high, road }: WeekStreet): Pic {
  const p = new Pic(W, H);
  for (let y = 0; y < road; y++) {
    const hour = Math.max(0, Math.min(11.999, ((y - first) / high) * 12));
    for (let x = 0; x < W; x++) p.dot(x, y, "hr" + ditherStep(hour, x, y));
  }
  const random = seeded(12);
  for (let k = 0; k < W / 7; k++) {
    const early = random() < 0.75;
    const y = early ? random() * (first + high * 0.15) : first + high * (0.93 + random() * 0.07);
    p.dot((random() * W) | 0, y, "lamp0");
  }
  const pavement = road - 12;
  p.rect(0, pavement, W, 12, "con1").dither(0, pavement, W, 12, "con2", 0.2);
  p.rect(0, pavement, W, 1, "con3");
  roadBelow(p, road);
  p.lamp.fill(0.9);
  return p;
}

/** The same road going on under the text box. */
export function roadPic(W: number, H: number): Pic {
  const p = new Pic(W, H);
  paintAsphalt(p, 0);
  p.lamp.fill(0.9);
  return p;
}

function roadBelow(p: Pic, y: number): void {
  p.rect(0, y, p.w, 1, "con0").rect(0, y + 1, p.w, 2, "con3");
  paintAsphalt(p, y + 3);
  for (let x = 6; x < p.w; x += 20) p.rect(x, y + 11, 11, 1, "cloth1");
}

function paintAsphalt(p: Pic, y: number): void {
  p.rect(0, y, p.w, p.h - y, "asp2");
  const random = seeded(44);
  for (let k = 0; k < (p.w * (p.h - y)) / 14; k++)
    p.dot(random() * p.w, y + random() * (p.h - y), random() < 0.5 ? "asp1" : "asp3");
}
