import { describe, expect, it } from "vitest";

import {
  bedIn,
  housesFor,
  placeRooms,
  type PlacedRoom,
  type Room,
} from "@/components/calendar/houses-scene";
import type { Shift } from "@/lib/api";
import { dayHousePic, type HouseGround, type HouseShape } from "@/lib/pixel/day-house";
import { atWork, workRoomPic, type WorkRoom } from "@/lib/pixel/day-room";

const laptop: HouseShape = { width: 66, roof: 18, high: 130, floor: 24, front: 11 };
const phone: HouseShape = { width: 24, roof: 14, high: 150, floor: 22, front: 25 };
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const dotsOf = (shape: HouseShape, day: number, ground: HouseGround) =>
  dayHousePic(shape, day, ground).i.join();

describe("the seven houses", () => {
  it.each([
    ["laptop", laptop],
    ["phone", phone],
  ])("are all different on a %s", (_, shape) => {
    expect(new Set(DAYS.map((day) => dotsOf(shape, day, "bare"))).size).toBe(7);
  });

  it("have snow only on a day without time, and no two grounds look the same", () => {
    const grounds: HouseGround[] = ["bare", "snow", "grass", "flowers"];
    for (const day of DAYS)
      expect(new Set(grounds.map((ground) => dotsOf(laptop, day, ground))).size).toBe(4);
    const roofOf = (ground: HouseGround) =>
      dayHousePic(laptop, 0, ground).i.slice(0, laptop.width * laptop.roof);
    expect(roofOf("grass")).toEqual(roofOf("bare"));
    expect(roofOf("snow")).not.toEqual(roofOf("bare"));
  });
});

describe("a room at work", () => {
  const room: WorkRoom = { width: 58, high: 40, color: "#c2410c", letter: "R", done: false };

  it.each([-400, -66, -1, 0, 14, 900])("can be drawn at x = %i at any time", (x) => {
    for (let time = 0; time < 9000; time += 90) {
      const things = atWork(room, { x, y: 0 }, null, { time, moving: true });
      expect(things.length).toBeGreaterThanOrEqual(2); // the student and the counter
      expect(things.filter(({ pic }) => !pic?.w)).toEqual([]);
    }
  });

  it("has nobody in it when it is too low, and always the same picture without movement", () => {
    expect(atWork({ ...room, high: 14 }, { x: 0, y: 0 }, null, { time: 0, moving: false })).toEqual(
      [],
    );
    const at = (time: number) => atWork(room, { x: 0, y: 0 }, null, { time, moving: false });
    expect(at(3600)).toEqual(at(0));
  });

  it("keeps the student and the counter inside", () => {
    for (const high of [18, 24, 40, 90]) {
      const things = atWork({ ...room, high }, { x: 0, y: 0 }, null, { time: 0, moving: false });
      expect(things).toHaveLength(2);
      for (const { pic, y } of things) {
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y + pic.h).toBeLessThanOrEqual(high);
      }
    }
  });

  it("looks closed when the shift is over", () => {
    expect(workRoomPic({ ...room, done: true }).i).not.toEqual(workRoomPic(room).i);
  });
});

describe("the bed upstairs", () => {
  const houses = housesFor({ unit: 2, width: 195, height: 270 });
  const night = (from: number, to: number): PlacedRoom[] =>
    placeRooms(
      [
        {
          shift: {} as Shift,
          house: 0,
          from,
          to,
          late: true,
          label: 18,
          beside: false,
        } satisfies Room,
      ],
      houses,
    );

  it("is there in a night without a shift", () => {
    // 39 dots are free, but a bedroom is never higher than 20
    expect(bedIn([], houses)).toEqual({ top: houses.y(0) + 1, high: 20 });
    expect(bedIn(night(17 * 60, 22 * 60), houses)).toEqual(bedIn([], houses));
  });

  it("is never in the hours of a shift", () => {
    const [early, late] = [night(0, 60), night(3 * 60, 9 * 60)];
    expect(bedIn(early, houses)).toEqual({ top: early[0]!.top + early[0]!.high, high: 18 });
    expect(bedIn(late, houses)).toEqual({ top: houses.y(0) + 1, high: 19 });
    expect(late[0]!.top).toBe(houses.y(0) + 1 + 19);
    expect(bedIn(night(0, 6 * 60), houses)).toBeNull();
  });
});
