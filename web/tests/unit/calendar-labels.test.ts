import { describe, expect, it } from "vitest";

import { housesFor, placeRooms, type Room } from "@/components/calendar/houses-scene";
import {
  labelSizes,
  placeLabels,
  shortTime,
  textWidth,
  timeLines,
  type WantedLabel,
} from "@/components/calendar/labels";
import { hasRoomToStick } from "@/components/calendar/scrolling";
import type { Shift } from "@/lib/api";
import { Road, roadPlanFor } from "@/lib/pixel/road";

const UNIT = 2;
const road = new Road(roadPlanFor({ unit: UNIT, width: 195 }, "2026-12-28", 21));

describe("short times", () => {
  it.each([
    ["09:00", false, "9"],
    ["15:30", false, "15:30"],
    ["00:00", false, "0"],
    ["00:00", true, "24"],
    ["01:30", true, "1:30"],
  ])("%s (end: %s) is %s", (time, isEnd, short) => expect(shortTime(time, isEnd)).toBe(short));

  it("take two lines only when one is too long", () => {
    expect(timeLines("17:00", "22:00", 50)).toEqual(["17–22"]);
    expect(timeLines("17:30", "22:30", 50)).toEqual(["17:30–", "22:30"]);
  });
});

describe("words on the road", () => {
  const label = (key: string, from: string, to: string, width = 100): WantedLabel => ({
    key,
    kind: "month",
    text: key,
    width,
    from,
    to,
  });

  it("never lie on each other or on the face of a futon", () => {
    const futon = { from: "2027-01-04", to: "2027-01-10" };
    const placed = placeLabels(
      road,
      UNIT,
      [
        label("over", futon.from, futon.to, 180),
        label("a", "2027-01-04", "2027-01-06"),
        label("b", "2027-01-05", "2027-01-20"),
      ],
      [futon],
    );
    const face = (road.plot(futon.from)!.x - road.cell / 2 + 20) * UNIT;
    expect(placed[0]).toMatchObject({ key: "over", row: 1 });
    expect(placed[0]!.left).toBeGreaterThanOrEqual(face);
    placed.forEach((a, i) => {
      expect(a.left + a.width).toBeLessThanOrEqual(road.width * UNIT);
      for (const b of placed.slice(i + 1))
        if (a.row === b.row)
          expect(a.left + a.width <= b.left || b.left + b.width <= a.left).toBe(true);
    });
  });

  it("are left out when there is no road for them", () => {
    const wanted = Array.from({ length: 9 }, (_, i) =>
      label(`${i}`, "2026-12-28", "2027-01-03", 150),
    );
    expect(placeLabels(road, UNIT, wanted, []).length).toBeLessThan(9);
  });
});

describe("the label of a stretch over the limit", () => {
  const futon = { from: "2027-01-07", to: "2027-01-13" }; // Thursday to Wednesday: 4 plots, then 3
  const over = (from: string, to: string, width: number): WantedLabel => ({
    key: "over",
    kind: "over",
    text: "4h over the limit 7–13 Jan",
    width,
    from,
    to,
    short: { text: "4h over", width: 80 },
  });

  it("is shorter when the whole text has no room, and never left out", () => {
    const [label] = placeLabels(road, UNIT, [over(futon.from, futon.to, 210)], [futon]);
    expect(label).toMatchObject({ row: 1, text: "4h over" });
  });

  it("stands beside its day when one plot is all there is", () => {
    const day = { from: "2027-01-10", to: "2027-01-10" };
    const [label] = placeLabels(road, UNIT, [over(day.from, day.to, 210)], [day]);
    expect(label).toMatchObject({ row: 1, text: "4h over" });
  });

  it("keeps clear of the things on the road when it can", () => {
    const walker = { row: 0, left: 24, right: 60 };
    const [label] = placeLabels(
      road,
      UNIT,
      [{ ...over("2026-12-28", "2027-01-03", 100), short: undefined }],
      [],
      { student: [walker], arrows: [] },
    );
    expect(label!.left).toBeGreaterThan(walker.right);
  });
});

describe("the rooms of a house", () => {
  const houses = housesFor({ unit: 2, width: 195, height: 260 });
  const room = (from: number, to: number): Room => ({
    shift: { id: `${from}` } as Shift,
    house: 0,
    from,
    to,
    late: false,
    label: 18,
    beside: false,
  });

  it("are high enough to press, stay on the wall and never cover each other", () => {
    const placed = placeRooms([room(1380, 1440), room(1260, 1350), room(0, 60)], houses).sort(
      (a, b) => a.top - b.top,
    );
    expect(placed).toHaveLength(3);
    for (const r of placed) {
      expect(r.high * 2).toBeGreaterThanOrEqual(44);
      expect(r.top + r.high).toBeLessThanOrEqual(houses.ground);
    }
    placed
      .slice(1)
      .forEach((r, i) => expect(r.top).toBeGreaterThanOrEqual(placed[i]!.top + placed[i]!.high));
  });
});

describe("larger text", () => {
  it.each([
    ["a phone", 844, 64, 16, true],
    ["a phone with Safari's bars", 664, 64, 16, true],
    ["the smallest phone", 568, 64, 16, true],
    ["a laptop at 400% zoom", 256, 64, 16, false],
    ["a laptop at 200% zoom", 450, 64, 16, false],
    ["a phone with text at 200%", 844, 160, 32, false],
  ])("on %s (%i px) the box sticks to the window: %s", (_, height, head, rem, sticks) =>
    expect(hasRoomToStick(height, head, rem)).toBe(sticks),
  );

  it("gives a plate two lines, and never cuts off the times", () => {
    const [usual, large] = [labelSizes(51, 1), labelSizes(51, 2)];
    expect(usual.plate.lines).toBe(1);
    expect(large.plate.lines).toBe(2);
    expect(large.plate.height).toBeGreaterThan(usual.plate.height * 3);
    expect(large.times.font).toBeGreaterThan(usual.times.font);
    expect(textWidth("15:30", large.times.font)).toBeLessThanOrEqual(large.room + 1);
  });
});
