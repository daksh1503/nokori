import type { Shift } from "@/lib/api";
import { HOUSE_ROOF, dayWallPic, houseWallPic, litRoomPic } from "@/lib/pixel/houses";
import { stamp } from "@/lib/pixel/px";
import { type Frame, lampsTo } from "@/lib/pixel/stage";

/** CSS pixels: the hours on the left, the keys and the day plates above, the street with its signs below. */
const AXIS = 40;
export const PLATES_AT = 70;
const ABOVE = 94;
const STREET = 48;
/** A room is at least this high: it holds a letter and two lines of times, and can be pressed. */
const LEAST_ROOM = 56;
/** From this height on somebody can stand below the label. */
const ROOM_FOR_SOMEONE = 82;
const DAY_MINUTES = 1440;
const SLIDE_MS = 200;

export type Houses = {
  /** Width of the whole picture and of one house, in dots. */
  all: number;
  height: number;
  width: number;
  /** Top of the roofs, height of the 24 hours, and the ground, in dots. */
  top: number;
  high: number;
  ground: number;
  leastRoom: number;
  roomForSomeone: number;
  x: (house: number) => number;
  y: (minute: number) => number;
};

/** Where the seven houses stand in a picture of this size. */
export function housesFor(grid: { unit: number; width: number; height: number }): Houses {
  const dots = (cssPixels: number) => Math.ceil(cssPixels / grid.unit);
  const axis = dots(AXIS);
  const width = Math.floor((grid.width - axis - 1) / 7);
  const top = dots(ABOVE);
  const high = Math.max(80, grid.height - top - HOUSE_ROOF - dots(STREET));
  return {
    all: grid.width,
    height: grid.height,
    width,
    top,
    high,
    ground: top + HOUSE_ROOF + high,
    leastRoom: dots(LEAST_ROOM),
    roomForSomeone: dots(ROOM_FOR_SOMEONE),
    x: (house) => axis + house * width,
    y: (minute) => top + HOUSE_ROOF + Math.round((minute / DAY_MINUTES) * high),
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
};
export type PlacedRoom = Room & { x: number; top: number; width: number; high: number };

/** The rooms of one house: at their hours, high enough to press, never on each other. */
export function placeRooms(rooms: Room[], houses: Houses): PlacedRoom[] {
  const placed: PlacedRoom[] = [];
  let free = houses.y(0);
  for (const room of [...rooms].sort((a, b) => a.from - b.from)) {
    const high = Math.max(houses.leastRoom, houses.y(room.to) - houses.y(room.from));
    const top = Math.max(free, houses.y(room.from));
    placed.push({ ...room, x: houses.x(room.house), top, width: houses.width - 1, high });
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

export type HousesView = {
  houses: Houses;
  dates: string[];
  today: string;
  rooms: (PlacedRoom & { color: string; done: boolean })[];
};

/** Neutral walls only: a coloured house would look like a job. */
const WALLS = [0, 3];

/** The seven houses and their lit rooms; they slide when the days move on. */
export class HousesScene {
  private by = 0;
  private startedAt: number | null = null;

  slide(by: 1 | -1): void {
    this.by = by;
    this.startedAt = null;
  }

  draw(
    { g, stage, now, night, lamps }: Frame,
    { houses: h, dates, today, rooms }: HousesView,
  ): void {
    const sky = `sky|${h.all}|${h.height}|${h.top}|${h.high}`;
    g.drawImage(
      stage.layer(sky, () => dayWallPic(h.all, h.height, h.top, h.high)),
      0,
      0,
    );
    if (this.by) this.startedAt ??= now;
    const done = this.startedAt === null ? 1 : stage.progress(this.startedAt, SLIDE_MS);
    const dx = Math.round((1 - done) * this.by * h.width);
    const lit = lampsTo(night ? lamps : 1, h.all);
    dates.forEach((date, i) => {
      const kind = WALLS[Number(date.slice(8)) % WALLS.length]!;
      const house = stage.pic(`house|${h.width}|${h.high}|${kind}|${date === today}`, () =>
        houseWallPic(h.width - 1, h.high, kind, date === today),
      );
      stamp(g, house, h.x(i) + dx, h.top, night, h.x(i) > lit ? 0 : 1);
    });
    for (const r of rooms) {
      const room = stage.pic(`room|${r.width}|${r.high}|${r.color}`, () =>
        litRoomPic(r.width - 1, r.high, r.color, r.high >= h.roomForSomeone),
      );
      stamp(g, room, r.x + dx, r.top, night, r.done ? 1 : 2);
    }
  }
}
