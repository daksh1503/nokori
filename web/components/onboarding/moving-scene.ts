import { jarFor } from "@/components/settings/room-scene";
import { permitPic, uniformPic } from "@/lib/pixel/extra";
import type { RoomJob } from "@/lib/pixel/model";
import { css, once, outline, Pic, stamp } from "@/lib/pixel/px";
import { heatedTable, movingRoomPic, pendantLamp } from "@/lib/pixel/room";
import { catSprites, treeSprites } from "@/lib/pixel/sprites";
import { Hero, type Frame, type Grid, type Stage } from "@/lib/pixel/stage";

/*
 * Moving day: the empty room of the first steps. What the student tells Nokori
 * becomes a thing in it: the permit on the wall, a uniform for each job, a
 * postcard for each vacation, plums in the jar. Drawing only.
 */

export type RoomThings = {
  /** Null: not said yet. */
  permit: boolean | null;
  jobs: readonly RoomJob[];
  vacations: number;
  /** Null: the jar has not come out of its box yet. */
  bufferMinutes: number | null;
};

export type MovingPlace = {
  /** 2 is the close camera of wide screens. */
  scale: 1 | 2;
  width: number;
  height: number;
  floor: number;
  /** Middle of the part of the room the text box leaves free. */
  middle: number;
};

/** Dots from the top of a phone's screen to its text box. */
export const PHONE_ROOM = 126;
const PHONE_FLOOR = 100;
/** The narrow room is drawn 130 dots wide around its middle. */
const HALF_ROOM = 65;

export function movingPlace(grid: Grid, panelLeft: number): MovingPlace {
  if (!grid.wide) {
    const { width, height } = grid;
    return { scale: 1, width, height, floor: PHONE_FLOOR, middle: width >> 1 };
  }
  const height = Math.ceil(grid.height / 2);
  return {
    scale: 2,
    width: Math.ceil(grid.width / 2),
    height,
    floor: Math.max(PHONE_FLOOR, height - 48),
    middle: Math.max(HALF_ROOM, Math.round(panelLeft / 4)),
  };
}

const DROP_MS = 260;
const GLAD_MS = 1100;
const LEAVE_MS = 320;
const FAR_OUT = 26;
/** Asked for with every picture while the student hops. */
const FULL_SPEED_MS = 100;

const postcard = /* @__PURE__ */ once(() => {
  const p = new Pic(26, 19);
  p.rect(0, 0, 26, 19, "cloth0").rect(2, 2, 22, 9, "wat0").rect(2, 10, 22, 7, "grn1");
  p.dither(2, 10, 22, 7, "nano0", 0.4).rect(17, 3, 4, 4, "must0");
  p.rect(4, 4, 6, 1, "cloth0").put(treeSprites()[0], 4, 5);
  p.rect(0, 17, 26, 2, "cloth0").box(0, 0, 26, 19, "cloth2");
  return outline(p, "ink0");
});

function floorPic(W: number, H: number, from: number): Pic {
  const p = new Pic(W, H).rect(0, 0, W, H, "tat1");
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if ((x + ((y + from) >> 1)) % 3 === 0) p.dot(x, y, "tat0");
  p.lamp.fill(0.7);
  return p;
}

export class MovingRoom {
  private readonly hero: Hero;
  private readonly cameIn = new Map<string, number>();
  private isFirst = true;
  private gladSince = -Infinity;
  private leaving = false;
  private place: MovingPlace | null = null;

  constructor(private readonly stage: Stage) {
    this.hero = new Hero(stage);
  }

  draw(frame: Frame, place: MovingPlace, things: RoomThings): void {
    const { g } = frame;
    this.place = place;
    if (!this.leaving) this.hero.x = place.middle - 51;
    g.save();
    g.scale(place.scale, place.scale);
    this.drawRoom(frame, place);
    this.drawWall(frame, place, things);
    this.drawStudent(frame, place, things);
    this.drawTable(frame, place, things);
    g.restore();
    this.isFirst = false;
  }

  /** The student walks out of the room; gives the spot in dots of the canvas. */
  async leave(): Promise<{ x: number; y: number } | null> {
    const { place, hero } = this;
    if (!place) return null;
    this.leaving = true;
    await hero.walk(place.middle - HALF_ROOM - FAR_OUT, { maxMs: LEAVE_MS });
    const { scale, floor } = place;
    return { x: Math.max(0, hero.x + 9) * scale, y: (floor + 6) * scale };
  }

  private drawRoom(
    { g, stage, night, time }: Frame,
    { width, height, floor, middle }: MovingPlace,
  ) {
    const drawn = floor * 2;
    g.drawImage(
      stage.layer(`moving${width}|${floor}`, () => movingRoomPic(width, drawn)),
      0,
      0,
    );
    if (height > drawn)
      g.drawImage(
        stage.layer(`floor${width}|${height}`, () => floorPic(width, height - drawn, drawn)),
        0,
        drawn,
      );
    const swing = Math.round(Math.sin(time / 1300) * 0.8);
    stamp(g, pendantLamp(), middle - 17 + swing, 0, night, 2);
  }

  /** Puts a thing down; a new one drops the last bit and makes the student glad. */
  private drop({ g, night, still }: Frame, id: string, pic: Pic, x: number, y: number): void {
    const { stage } = this;
    if (!this.cameIn.has(id)) {
      this.cameIn.set(id, this.isFirst ? -Infinity : stage.now);
      if (!this.isFirst) this.gladSince = stage.now;
    }
    const a = still ? 1 : stage.progress(this.cameIn.get(id)!, DROP_MS);
    const lift = Math.round((1 - a) * (1 - a) * 40) - (a > 0.7 && a < 1 ? 2 : 0);
    stamp(g, pic, Math.round(x), Math.round(y - lift), night, 2);
  }

  /** Forgets things that are gone, so that they can come in again. */
  private keepOnly(ids: readonly string[]): void {
    for (const id of this.cameIn.keys()) if (!ids.includes(id)) this.cameIn.delete(id);
  }

  private drawWall(frame: Frame, { middle, floor }: MovingPlace, { permit, jobs }: RoomThings) {
    const { g, stage, night } = frame;
    const left = middle - HALF_ROOM;
    const card = stage.pic(`permit${permit}`, () => permitPic(permit === true));
    const cardY = floor - 61;
    if (permit) this.drop(frame, "permit", card, left + 2, cardY);
    else stamp(g, card, left + 2, cardY, night, 1);

    const from = left + 78;
    const room = HALF_ROOM * 2 - 78 - 24;
    const step = Math.min(24, room / Math.max(1, jobs.length - 1));
    jobs.forEach((job, i) => {
      const pic = stage.pic(`uniform${job.color}${job.letter}`, () =>
        uniformPic(job.color, job.letter),
      );
      this.drop(frame, `job${i}`, pic, from + i * step, 37);
    });
  }

  private drawTable(
    frame: Frame,
    { middle, floor }: MovingPlace,
    { permit, jobs, vacations, bufferMinutes }: RoomThings,
  ) {
    const { g, night, time, still } = frame;
    stamp(g, heatedTable(), middle - 38, floor - 8, night, 2);
    const cards = Math.min(3, vacations);
    for (let i = 0; i < cards; i++)
      this.drop(frame, `card${i}`, postcard(), middle - 30 + i * 5, floor - 25 + i * 2);
    if (bufferMinutes !== null) {
      const jar = jarFor(bufferMinutes)();
      this.drop(frame, "jar", jar, middle + 9, floor - 5 - jar.h);
    }
    const cat = catSprites().loaf[!still && time % 3400 > 1900 ? 1 : 0]!;
    stamp(g, cat, middle + 40, floor + 21 - cat.h, night, 2);
    this.keepOnly([
      ...(permit ? ["permit"] : []),
      ...jobs.map((_, i) => `job${i}`),
      ...Array.from({ length: cards }, (_, i) => `card${i}`),
      ...(bufferMinutes === null ? [] : ["jar"]),
    ]);
  }

  private drawStudent({ g, night, time, still }: Frame, { floor }: MovingPlace, t: RoomThings) {
    const { hero, stage } = this;
    const glad = !still && stage.now - this.gladSince < GLAD_MS;
    if (!this.leaving) hero.act = t.permit === false ? "tired" : glad ? "happy" : "front";
    if (glad) stage.stir(FULL_SPEED_MS);
    const hop = glad ? Math.abs(Math.sin((stage.now - this.gladSince) / 130)) * 5 : 0;
    const sprite = hero.sprite(time);
    const feet = floor + 22;
    g.fillStyle = css("wood4", night);
    g.fillRect(Math.round(hero.x) + 2, feet - 1, 15, 2);
    stamp(g, sprite, Math.round(hero.x), Math.round(feet - sprite.h - hop), night, 2, hero.flip);
  }
}
