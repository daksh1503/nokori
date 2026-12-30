import { type TownMap, longFuton, walkerHome, walkerStep } from "@/lib/pixel/map";
import type { DateRange, TownDay, TownShop } from "@/lib/pixel/model";
import { type Placed, stampAll } from "@/lib/pixel/px";
import type { Road } from "@/lib/pixel/road";
import { puffSprites } from "@/lib/pixel/sprites";
import { type Frame, type Point, type Stage, lampsTo } from "@/lib/pixel/stage";
import { futonSprites } from "@/lib/pixel/things";

import { isSameProblem } from "./days";

/*
 * The town map in movement. It knows the days as drawings only; what is true
 * about them stands in the HTML above it.
 */

const DROP_DELAY_MS = 180;
const DROP_MS = 420;
const DUST_MS = 600;
const SHRINK_MS = 450;
const HOP_AWAY_MS = 700;
/** How much of the futon is left in each step while it wakes up. */
const FULL_SPEED_MS = 100;
/** The shops that could be given up hop one after the other, not all the time. */
const HOP_EVERY_MS = 2600;
const HOP_APART_MS = 300;
const SHRINKING = [1, 0.8, 0.6, 0.42, 0.28, 0.18];

type Building = { shopId: string; startedAt: number | null; dusted: boolean };
type Dust = { date: string; startedAt: number | null };
type Waking = { range: DateRange; startedAt: number };

const HOP = [1, 3, 2];
const hopOf = (time: number): number => HOP[((time % HOP_EVERY_MS) / 100) | 0] ?? 0;

export type MapView = {
  map: TownMap;
  /** False while the hours on the map may be out of date: then nobody knows what is solved. */
  hoursKnown: boolean;
  /** Names the picture under everything: the same key, the same picture. */
  groundKey: string;
  selected: string | null;
  today: string;
  /** Shops that could be given up: they hop a little, in turn. */
  choices: ReadonlySet<string>;
  /** The part of the map that can be seen, in dots. */
  top: number;
  bottom: number;
};

export class MapScene {
  private map: TownMap | null = null;
  /** The stretches over a limit when they were last known. */
  private over: TownMap["data"]["over"] = [];
  private walkerAt: number | null = null;
  private building: Building | null = null;
  private dust: Dust | null = null;
  private waking: Waking | null = null;

  /** A shift was added: its shop drops onto the plot. */
  build(shopId: string): void {
    this.building = { shopId, startedAt: null, dusted: false };
  }

  /** A shift was removed: dust where the shop stood. */
  clear(date: string): void {
    this.dust = { date, startedAt: null };
  }

  /** Where the small student stands, in dots. */
  walker(): Point | null {
    if (!this.map || this.walkerAt === null) return null;
    const { x, y } = this.map.road.at(this.walkerAt);
    return { x, y };
  }

  draw({ g, stage, now, time, dt, night, lamps, still }: Frame, view: MapView): void {
    const { road } = view.map;
    this.change(view, stage, now);
    const { top, bottom } = view;
    const y = Math.max(0, Math.floor(top));
    const high = Math.min(road.height, Math.ceil(bottom)) - y;
    if (high <= 0) return;
    const ground = stage.layer(view.groundKey, () => view.map.ground);
    g.drawImage(ground, 0, y, road.width, high, 0, y, road.width, high);
    const things = view.map.things({
      time,
      moving: !still,
      selected: view.selected,
      walker: this.walk(stage, road, view.selected ?? view.today, dt),
      lampsTo: lampsTo(night ? lamps : 1, road.width),
      top,
      bottom,
      lift: (shop, day) => this.lift(shop, day, view, stage, now, time),
    });
    stampAll(g, things, night);
    stampAll(g, this.wakingThings(road, stage), night);
    stampAll(g, this.dustThings(road, stage, now), night);
    stage.particles.draw(g, night);
  }

  /** A futon that is not there any more gets up and hops away. */
  private change({ map, hoursKnown }: MapView, stage: Stage, now: number): void {
    if (map === this.map) return;
    const before = this.map;
    this.map = map;
    if (before && before.road !== map.road) this.walkerAt = null;
    if (!hoursKnown) return;
    const gone = this.over.find((a) => !map.data.over.some((b) => isSameProblem(a, b)));
    this.over = map.data.over;
    if (gone && !stage.still) this.waking = { range: gone, startedAt: now };
  }

  private walk(stage: Stage, road: Road, date: string, dt: number) {
    const plot = road.plot(date);
    if (!plot) return null;
    const goal = walkerHome(road, plot);
    const step = walkerStep(this.walkerAt ?? goal, goal, stage.still, dt || undefined);
    this.walkerAt = step.at;
    if (step.walking) stage.stir(FULL_SPEED_MS);
    return step;
  }

  private lift(
    shop: TownShop,
    day: TownDay,
    view: MapView,
    stage: Stage,
    now: number,
    time: number,
  ): number | null {
    if (stage.still) return 0;
    // saved, but the server has not answered: it drops when it is really there
    if (shop.id.startsWith("pending-")) return null;
    const b = this.building;
    if (b?.shopId !== shop.id) {
      const turn = [...view.choices].indexOf(shop.id);
      return turn >= 0 ? hopOf(time - turn * HOP_APART_MS) : 0;
    }
    b.startedAt ??= now + DROP_DELAY_MS;
    if (now < b.startedAt) return null;
    const a = stage.progress(b.startedAt, DROP_MS);
    if (a >= 1 && !b.dusted) {
      b.dusted = true;
      this.raiseDust(view.map.road, day.date, stage);
    }
    return Math.round((1 - a) ** 2 * 46);
  }

  private raiseDust(road: Road, date: string, stage: Stage): void {
    const plot = road.plot(date);
    if (!plot) return;
    for (let k = 0; k < 8; k++) {
      const side = k < 4 ? -1 : 1;
      stage.particles.add({
        x: plot.x + side * 8,
        y: plot.y + road.floor,
        vx: side * (6 + k * 4),
        vy: -10,
        gravity: 30,
        life: 0.5,
        look: { color: "cloth1", size: 2, shrinks: true },
      });
    }
  }

  private dustThings(road: Road, stage: Stage, now: number): Placed[] {
    if (!this.dust) return [];
    this.dust.startedAt ??= now;
    const a = stage.progress(this.dust.startedAt, DUST_MS);
    const plot = road.plot(this.dust.date);
    if (a >= 1 || !plot) {
      this.dust = null;
      return [];
    }
    const puff = puffSprites()[Math.min(3, (a * 5) | 0)]![Math.min(2, (a * 3) | 0)]!;
    return Array.from({ length: 7 }, (_, k) => ({
      pic: puff,
      x: plot.x - 4 + Math.cos(k * 0.9) * a * 14,
      y: plot.y + road.floor - 12 + Math.sin(k * 0.9) * a * 12,
    }));
  }

  private wakingThings(road: Road, stage: Stage): Placed[] {
    if (!this.waking) return [];
    const { range, startedAt } = this.waking;
    const stretch = road.range(range.from, range.to);
    const shrink = stage.progress(startedAt, SHRINK_MS);
    const hop = stage.progress(startedAt + SHRINK_MS, HOP_AWAY_MS);
    if (!stretch || hop >= 1) {
      this.waking = null;
      return [];
    }
    const [from, to] = stretch;
    if (shrink < 1) {
      const step = Math.min(SHRINKING.length - 1, (shrink * SHRINKING.length) | 0);
      const part = longFuton(road, [from, from + (to - from) * SHRINKING[step]!]);
      return part ? [part] : [];
    }
    const { x, y } = road.at(from + 12);
    const high = Math.abs(Math.sin(hop * Math.PI * 4)) * 9;
    return [
      { pic: futonSprites().nap, x: x - 10 + hop * hop * road.width * 0.7, y: y - 11 - high },
    ];
  }
}
