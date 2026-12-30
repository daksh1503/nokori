import type { Shift } from "@/lib/api";
import {
  dayHousePic,
  doorAt,
  isWideHouse,
  wallInset,
  weekStreetPic,
  type HouseGround,
  type HouseShape,
} from "@/lib/pixel/day-house";
import {
  BEDROOM,
  atWork,
  bedroomPic,
  breathOf,
  sleepLettersAt,
  workRoomPic,
  type WorkRoom,
} from "@/lib/pixel/day-room";
import { sleepingFuton } from "@/lib/pixel/map";
import { stamp, stampAll } from "@/lib/pixel/px";
import { Road } from "@/lib/pixel/road";
import type { Frame } from "@/lib/pixel/stage";
import { runsIntoNextDay } from "@/lib/facts";

/** CSS pixels: the hours on the left. */
const AXIS = 40;
/** A room is at least this high, so that it can be pressed. */
const LEAST_ROOM = 44;
/** The door under the plate of a narrow house, and the foot of the sign before it. */
const DOOR = 24;
const SIGN_FOOT = 4;
const DAY_MINUTES = 1440;
/** The hours somebody without a shift sleeps through. */
const NIGHT_ENDS = 360;
const SLIDE_MS = 240;
const SLIDE_STEPS = 8;
/** In dots. */
const ROAD = 19;
const LOW_ROAD = 4;
/** From this height on (dots) there is room for the whole road. */
const TALL = 230;

export type Houses = {
  /** Width of the whole picture, of the hours, and of one house with its ground, in dots. */
  all: number;
  height: number;
  axis: number;
  width: number;
  /** Top of the roofs, height of the 24 hours, and the foot of the ground before the doors. */
  top: number;
  high: number;
  ground: number;
  /** Where the road begins; `hasRoad` when a futon has room on it. */
  road: number;
  hasRoad: boolean;
  shape: HouseShape;
  leastRoom: number;
  /** The middle of the door from the left edge of a house. */
  door: number;
  x: (house: number) => number;
  y: (minute: number) => number;
};

/** CSS pixels of the keys above the roofs, of the plate over a door and of the sign before it. */
export type HouseLabels = { keys: number; plate: number; sign: number };
const USUAL_LABELS: HouseLabels = { keys: 58, plate: 19, sign: 46 };

export const houseWidth = (grid: { unit: number; width: number }): number =>
  Math.floor((grid.width - Math.ceil(AXIS / grid.unit) - 1) / 7);

/** Where the seven houses stand in a picture of this size. */
export function housesFor(
  grid: { unit: number; width: number; height: number },
  labels = USUAL_LABELS,
): Houses {
  const dots = (cssPixels: number) => Math.ceil(cssPixels / grid.unit);
  const axis = dots(AXIS);
  const width = houseWidth(grid);
  const isWide = isWideHouse(width);
  const isTall = grid.height >= TALL || isWide;
  const roof = isWide ? 18 : isTall ? 14 : 11;
  const floor = isWide ? 24 : dots(labels.plate + DOOR);
  // on narrow plots the sign of the day stands before the door, on the ground
  const front = isWide ? 11 : dots(labels.sign + SIGN_FOOT);
  const road = isTall ? ROAD : LOW_ROAD;
  const top = dots(labels.keys);
  const high = Math.max(72, grid.height - top - roof - floor - front - road);
  const shape = { width, roof, high, floor, front };
  const ground = top + roof + high + floor + front;
  return {
    all: grid.width,
    height: grid.height,
    axis,
    width,
    top,
    high,
    ground,
    road: ground,
    hasRoad: isTall,
    shape,
    leastRoom: dots(LEAST_ROOM),
    door: doorAt(shape.width),
    x: (house) => axis + house * width,
    y: (minute) => top + roof + Math.round((minute / DAY_MINUTES) * high),
  };
}

/** "17:30" as a minute of the day: a place on the wall, not an amount of work. */
export const minuteOf = (time: string): number =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export type Room = {
  shift: Shift;
  house: number;
  from: number;
  to: number;
  /** The end of a shift from the night before. */
  late: boolean;
  /** Height of the words in it, in dots. */
  label: number;
  /** The words leave room for the student beside them. */
  beside: boolean;
};
export type PlacedRoom = Room & { x: number; top: number; width: number; high: number };

export const roomWidthIn = ({ shape }: Houses): number => shape.width - wallInset(shape.width) * 2;

/** The rooms of one house: at their hours, high enough to press, never on each other. */
export function placeRooms(rooms: Room[], houses: Houses): PlacedRoom[] {
  const placed: PlacedRoom[] = [];
  const inset = wallInset(houses.shape.width);
  const width = roomWidthIn(houses);
  let free = houses.y(0);
  for (const room of [...rooms].sort((a, b) => a.from - b.from)) {
    const high = Math.max(
      houses.leastRoom,
      room.label + 2,
      houses.y(room.to) - houses.y(room.from),
    );
    const top = Math.max(free, houses.y(room.from));
    placed.push({ ...room, x: houses.x(room.house) + inset, top, width, high });
    free = top + high;
  }
  // too low at the end of the day: everything that is in the way moves up
  let floor = houses.y(DAY_MINUTES);
  for (const room of [...placed].reverse()) {
    room.top = Math.min(room.top, floor - room.high);
    floor = room.top;
  }
  return placed;
}

/** The largest place for a bed in the small hours of a house; none when it is a night at work. */
export function bedIn(rooms: PlacedRoom[], houses: Houses): { top: number; high: number } | null {
  const [from, to] = [houses.y(0) + 1, houses.y(NIGHT_ENDS)];
  const busy = rooms.filter((r) => r.top < to).sort((a, b) => a.top - b.top);
  let best = { top: from, high: 0 };
  let free = from;
  for (const next of [
    ...busy.map((r) => ({ top: r.top, end: r.top + r.high })),
    { top: to, end: to },
  ]) {
    if (next.top - free > best.high) best = { top: free, high: next.top - free };
    free = Math.max(free, next.end);
  }
  return best.high >= BEDROOM.least ? { ...best, high: Math.min(best.high, BEDROOM.most) } : null;
}

/** One day as a house. */
export type HouseView = {
  /** 0 is Monday. */
  weekday: number;
  ground: HouseGround;
  rooms: (PlacedRoom & Pick<WorkRoom, "color" | "letter" | "done">)[];
  /** Null while nobody knows the shifts, or when there is no room for a bed. */
  bed: { top: number; high: number } | null;
};

export type HousesView = {
  houses: Houses;
  /** The day before the seven, the seven, and the day after: they slide in from the edges. */
  days: HouseView[];
  /** These 7 days are over the limit: the Big Futon lies on their road. */
  over: boolean;
};

/** The seven houses with their rooms; they slide when the days move on. */
export class HousesScene {
  private by = 0;
  private startedAt: number | null = null;

  slide(by: 1 | -1): void {
    this.by = by;
    this.startedAt = null;
  }

  draw(frame: Frame, { houses: h, days, over }: HousesView): void {
    const { g, stage, now, night, time, still } = frame;
    const sky = `week|${h.all}|${h.height}|${h.top}|${h.high}`;
    const street = { width: h.all, height: h.height, first: h.y(0), high: h.high, road: h.road };
    g.drawImage(
      stage.layer(sky, () => weekStreetPic(street)),
      0,
      0,
    );
    const dx = this.offset(frame, h.width, now);
    g.save();
    g.beginPath();
    g.rect(h.axis, 0, h.all - h.axis, h.height);
    g.clip();
    const moment = { time, moving: !still };
    days.forEach((day, k) => {
      const x = h.x(k - 1) + dx;
      if (x + h.width <= h.axis || x >= h.all) return;
      const { shape } = h;
      const key = `house|${Object.values(shape).join()}|${day.weekday}|${day.ground}`;
      g.drawImage(
        stage.layer(key, () => dayHousePic(shape, day.weekday, day.ground)),
        x,
        h.top,
      );
      if (day.bed) this.asleep(frame, day.bed, x + wallInset(shape.width), roomWidthIn(h), moment);
      for (const room of day.rooms) {
        const at = { x: room.x + dx, y: room.top };
        const look: WorkRoom = { ...room, open: openSide(room) };
        const roomKey = `room|${room.width}|${room.high}|${room.color}|${room.letter}|${room.done}|${look.open}`;
        stamp(
          g,
          stage.pic(roomKey, () => workRoomPic(look)),
          at.x,
          at.y,
          night,
          room.done ? 1 : 2,
        );
        if (!room.done)
          stampAll(g, atWork(look, at, room.beside ? null : room.label, moment), night);
      }
    });
    g.restore();
    if (over && h.hasRoad && dx === 0) stampAll(g, futonOn(h, moment), night);
  }

  private asleep(
    { g, stage, night }: Frame,
    bed: { top: number; high: number },
    x: number,
    width: number,
    moment: { time: number; moving: boolean },
  ): void {
    const breath = breathOf(moment);
    const pic = stage.pic(`bed|${width}|${bed.high}|${breath}`, () =>
      bedroomPic(width, bed.high, breath),
    );
    stamp(g, pic, x, bed.top, night, 1);
    stampAll(g, sleepLettersAt(x, bed.top + 4, moment), night);
  }

  /** How far the houses still have to go, in whole steps as in an old game. */
  private offset({ stage }: Frame, width: number, now: number): number {
    if (!this.by) return 0;
    this.startedAt ??= now;
    const done = stage.progress(this.startedAt, SLIDE_MS);
    if (done >= 1) this.by = 0;
    return Math.round((1 - Math.floor(done * SLIDE_STEPS) / SLIDE_STEPS) * this.by * width);
  }
}

/** The same slide for the words over the houses. */
export const SLIDE = { duration: SLIDE_MS, easing: `steps(${SLIDE_STEPS})` };

const openSide = ({ late, shift }: Room): WorkRoom["open"] =>
  late ? "top" : runsIntoNextDay(shift) ? "bottom" : undefined;

const ANY_WEEK = { from: "2026-01-05", to: "2026-01-11" };

/** The Big Futon along the road of the seven houses. The dates only name the seven places. */
function futonOn(h: Houses, moment: { time: number; moving: boolean }) {
  const road = new Road({
    width: h.all,
    first: ANY_WEEK.from,
    days: 7,
    top: h.road,
    bottom: 0,
    floor: 0,
    toRoad: 10,
    rowHeight: ROAD,
  });
  return sleepingFuton(road, ANY_WEEK, moment);
}
