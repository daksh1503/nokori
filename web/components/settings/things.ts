/** Every setting is a thing in the room. Places are in dots from the left edge of the room. */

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

export const ROOM_WIDTH = 130;
export const ROOM_HEIGHT = 226;

export type Rect = { x: number; y: number; w: number; h: number };
type Place = Rect & {
  /** The middle of its sign. */
  sign: { x: number; y: number };
  /** What stays in the light while its box is open. */
  lit: readonly Rect[];
};

const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export const THINGS: Record<Thing, Place> = {
  // the lamp, and the window with the sky in it
  light: {
    ...rect(44, 22, 36, 24),
    sign: { x: 62, y: 38 },
    lit: [rect(41, 0, 42, 48), rect(0, 49, 60, 59)],
  },
  law: { ...rect(86, 15, 42, 36), sign: { x: 107, y: 42 }, lit: [rect(84, 14, 46, 30)] },
  permit: { ...rect(58, 56, 28, 24), sign: { x: 72, y: 73 }, lit: [rect(58, 55, 29, 24)] },
  vacations: { ...rect(59, 81, 26, 38), sign: { x: 72, y: 110 }, lit: [rect(57, 78, 30, 36)] },
  jobs: { ...rect(90, 57, 39, 38), sign: { x: 110, y: 86 }, lit: [rect(89, 55, 41, 36)] },
  timezone: { ...rect(27, 104, 25, 31), sign: { x: 39, y: 127 }, lit: [rect(25, 102, 29, 30)] },
  limits: { ...rect(1, 104, 25, 43), sign: { x: 2, y: 138 }, lit: [rect(1, 102, 25, 30)] },
  leave: { ...rect(92, 98, 36, 55), sign: { x: 110, y: 138 }, lit: [rect(89, 95, 41, 60)] },
  buffer: { ...rect(31, 146, 28, 36), sign: { x: 45, y: 173 }, lit: [rect(30, 144, 30, 34)] },
  movement: { ...rect(66, 200, 26, 24), sign: { x: 79, y: 215 }, lit: [rect(66, 201, 27, 18)] },
  name: { ...rect(105, 183, 25, 36), sign: { x: 128, y: 208 }, lit: [rect(104, 181, 26, 30)] },
};

/** Room for a sign and the word "Not saved yet" under it. */
const SIGNS_HEIGHT = 22;

/** The top and bottom dot of all that belongs to a thing, its signs too. */
export function extentOf(thing: Thing): { top: number; bottom: number } {
  const { lit, sign } = THINGS[thing];
  return {
    top: Math.min(...lit.map((r) => r.y)),
    bottom: Math.max(sign.y + SIGNS_HEIGHT, ...lit.map((r) => r.y + r.h)),
  };
}

/** The side of a wide room the thing is nearer to: there its box opens. */
export const sideOf = (thing: Thing): "left" | "right" =>
  THINGS[thing].x + THINGS[thing].w / 2 < ROOM_WIDTH / 2 ? "left" : "right";
