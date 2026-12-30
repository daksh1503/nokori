/**
 * The town map. Every row is one street, seven plots long; the road leaves it
 * through a tunnel on the right and comes out of one on the left. The caller
 * says what each day is like (model.ts); this file only draws it.
 */
import { backHouse } from "./houses";
import type { DateRange, TownDay, TownMapData, TownShop } from "./model";
import { miniSprites } from "./people";
import {
  col,
  type Light,
  Pic,
  type Placed,
  ditherStep,
  once,
  outline,
  seeded,
  spr,
  stack,
} from "./px";
import { BIG_CELL, MARGIN, type Plot, ROAD_HALF, Road, type Stretch, shopSizeFor } from "./road";
import { SHOP_SHAPES, type ShopSize, isStore, shopPic } from "./shop";
import { puffSprites, sleepLetters, treeSprites } from "./sprites";
import { futonFaces } from "./things";

/** The kerb round the days that decide a day. Its white has its own lamp light, or it is orange at night. */
col("kerbWhite", "#fff3dc", { lamp: "#fff3dc" });
const KERB_BLOCKS = ["curbO0", "kerbWhite"] as const;

// ---- the picture under everything -------------------------------------------------------

type RowArea = {
  r: number;
  /** Top of the row, the shops' ground, the foot of the houses behind, the end of the ground. */
  top: number;
  floor: number;
  back: number;
  low: number;
  /** Where the bank under the street above begins. */
  bank: number;
  plots: Plot[];
};

type Ground = {
  p: Pic;
  road: Road;
  big: boolean;
  days: (TownDay | undefined)[];
  random: () => number;
};

const isBig = (road: Road) => road.cell > BIG_CELL;

/**
 * The town without anything that moves or changes: houses, snow or grass, the
 * road, red asphalt under the futon. Shops, signs, futons and the kerb of the
 * 7 days are drawn on top (TownMap.things).
 */
export function mapPic(data: TownMapData, road: Road): Pic {
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  const p = new Pic(road.width, road.height);
  const days = road.plots.map((plot) => byDate.get(plot.date));
  const ground: Ground = { p, road, big: isBig(road), days, random: seeded(31) };
  paintMeadow(ground);
  for (let r = 0; r < road.rows; r++) paintRow(ground, r);
  paintRoad(ground);
  for (const range of data.over) paintRedAsphalt(ground, range);
  p.lamp.forEach((light, k) => {
    if (light < 0.42) p.lamp[k] = 0.42 + ((k * 7) % 5) * 0.02;
  });
  return p;
}

/** The meadow beside the town, for the space next to the map on wide screens. */
export function meadowPic(width: number, height: number): Pic {
  const p = new Pic(width, height);
  const random = seeded(58);
  paintMeadow({ p, random });
  for (let y = 6; y < height; y += 15) {
    const x = -4 + ((random() * (width + 4)) | 0);
    p.put(treeSprites()[random() < 0.5 ? 0 : 1], x, y + ((random() * 6) | 0));
  }
  return p;
}

function paintMeadow({ p, random: R }: Pick<Ground, "p" | "random">): void {
  const W = p.w;
  const H = p.h;
  p.rect(0, 0, W, H, "grn2");
  p.dither(0, 0, W, H, "grn3", (u, v) => 0.2 + 0.25 * Math.sin(u * 9 + v * 31));
  for (let k = 0; k < (W * H) / 60; k++)
    p.rect((R() * W) | 0, (R() * H) | 0, 1, 2, R() < 0.5 ? "grn1" : "grn3");
}

function paintRow(g: Ground, r: number): void {
  const { road } = g;
  const top = road.rowTop(r);
  const row: RowArea = {
    r,
    top,
    floor: top + road.floor,
    back: top + road.floor - 5,
    low: road.roadY(r) - 8,
    bank: r ? road.roadY(r - 1) + 9 : 0,
    plots: road.plots.filter((plot) => plot.r === r),
  };
  paintBank(g, row);
  paintTreeTops(g, row);
  paintBackHouses(g, row);
  g.p.shade(0, row.bank + 3, g.p.w, row.back + 2 - row.bank - 3, 1);
  paintPoles(g, row);
  paintGround(g, row);
  for (const plot of row.plots) paintPlot(g, row, plot);
}

/** The bank under the street above. */
function paintBank({ p }: Ground, { r, bank }: RowArea): void {
  p.rect(0, bank, p.w, 3, "con3").rect(0, bank, p.w, 1, "con1");
  for (let x = 0; x < p.w; x += 5) p.rect(x + (r % 2) * 2, bank + 1, 1, 2, "con4");
}

function paintTreeTops({ p, big, random: R }: Ground, { back, bank: up }: RowArea): void {
  for (let x = -3; x < p.w; x += 8 + ((R() * 9) | 0)) {
    const y = back - 12 - ((R() * (big ? 12 : 8)) | 0);
    const s = 4 + ((R() * 4) | 0);
    for (let b = -s; b <= s; b++) {
      for (let a = -s; a <= s; a++) {
        const inside = a * a + b * b < s * s + 1 + R() * 3 && y + b > up + 3;
        if (inside)
          p.dot(x + a, y + b, a + b < -s * 0.5 ? "grn1" : a + b > s * 0.5 ? "grn3" : "grn2");
      }
    }
  }
}

/** The backs of the town: never the same kind of house twice in a row. */
function paintBackHouses({ p, big, random: R }: Ground, { top, back }: RowArea): void {
  const tall = back - top - 1;
  let last = -1;
  for (let x = -4 - ((R() * 6) | 0); x < p.w;) {
    let k = (R() * 5) | 0;
    if (k === last) k = (k + 1 + ((R() * 3) | 0)) % 5;
    last = k;
    const wide = (big ? [24, 26, 20, 18, 26] : [20, 20, 16, 15, 17])[k] + ((R() * 7) | 0);
    const high = Math.min(tall, [0.72, 0.86, 0.6, 0.96, 0.4][k] * tall + (R() * 4 - 2)) | 0;
    backHouse(p, x, back + 2, wide, high, k, R);
    x += wide + (R() < 0.35 ? 3 + ((R() * 4) | 0) : 1);
  }
}

function paintPoles({ p, big, random: R }: Ground, { top: y0, back }: RowArea): void {
  let last: number | null = null;
  for (
    let x = 11 + ((R() * 14) | 0);
    x < p.w + 60;
    x += big ? 86 + ((R() * 30) | 0) : 52 + ((R() * 12) | 0)
  ) {
    p.rect(x, y0 - 3, 2, back + 7 - y0, "con4").rect(x, y0 - 3, 1, back + 7 - y0, "con2");
    p.rect(x - 3, y0 - 1, 8, 1, "con4")
      .dot(x - 3, y0 - 2, "cloth0")
      .dot(x + 4, y0 - 2, "cloth0");
    for (const [side, sag] of [
      [-3, 3],
      [5, 4],
    ]) {
      p.wire(last === null ? -20 : last + side, y0 - 1, x + side, y0 - 1, sag, "ink1");
    }
    last = x;
  }
}

/** One uneven strip along the whole street: snow without time, grass with time, bare earth when over. */
function paintGround({ p, road, days, random: R }: Ground, { r, back, low, plots }: RowArea): void {
  const plotAt = (x: number) =>
    plots[Math.max(0, Math.min(plots.length - 1, Math.floor((x - MARGIN) / road.cell)))];
  for (let x = 0; x < p.w; x++) {
    const edge = Math.round(
      back + 1.2 * Math.sin(x * 0.21 + r) + 1.4 * Math.sin(x * 0.083 + r * 2),
    );
    const foot = Math.round(low + 0.8 * Math.sin(x * 0.37 + r * 3) + 0.7 * Math.sin(x * 0.13));
    for (let y = edge; y <= foot; y++) {
      const plot = plotAt(x + Math.sin(y * 0.8 + r) * 2 + (R() - 0.5) * 5);
      const v = R();
      p.sun[y * p.w + x] = 2;
      p.dot(x, y, groundInk(days[plot.i], v, y === edge, y >= foot - 1));
    }
  }
}

/** What the ground says of a day: snow without time, grass with time, bare earth when nothing is said. */
export function groundInk(
  day: Pick<TownDay, "past" | "room"> | undefined,
  v: number,
  atEdge: boolean,
  atFoot: boolean,
): string {
  if (day?.past) return earthInk(v, atEdge);
  return day?.room ? grassInk(v, atEdge) : snowInk(v, atEdge, atFoot);
}

/** A day that is over says nothing about time. */
const earthInk = (v: number, atEdge: boolean) =>
  atEdge ? "pla1" : v < 0.05 ? "pla3" : v < 0.16 ? "pla1" : "pla2";

const grassInk = (v: number, atEdge: boolean) =>
  atEdge || v < 0.12 ? "grn0" : v > 0.94 ? "grn2" : "grn1";

function snowInk(v: number, atEdge: boolean, atFoot: boolean): string {
  if (atFoot) return "cloth1";
  if (atEdge) return "cloth0";
  return v < 0.03 ? "cool0" : v < 0.07 ? "cloth1" : "cloth0";
}

function paintPlot(g: Ground, row: RowArea, plot: Plot): void {
  const { p, big, days } = g;
  const day = days[plot.i];
  const cx = Math.round(plot.x);
  if (day?.room) {
    p.pool(plot.x, row.floor - 6, 16, 16, 0.8);
    paintGrassTufts(g, row, plot, day.vacation);
    if (big && day.shops.length < 2) {
      const right = plot.i % 2;
      p.put(treeSprites()[right], cx + (right ? 19 : -27), row.floor - 10 + (plot.i % 3));
    }
  } else if (!day?.past) paintSnowDrifts(g, row, plot);
  for (const shop of day?.shops ?? []) if (!shop.done) p.pool(cx, row.floor, 20, 13, 1.5);
}

/** Soft drifts, and the student's footprints. */
function paintSnowDrifts(
  { p, road, big, random: R }: Ground,
  { floor }: RowArea,
  plot: Plot,
): void {
  const x0 = Math.round(plot.x - road.cell / 2);
  const c = Math.round(road.cell);
  for (let k = 0; k < (big ? 4 : 2); k++) {
    const a = x0 + 2 + ((R() * (c - 10)) | 0);
    const b = floor - 3 + ((R() * 8) | 0);
    const l = 5 + ((R() * 6) | 0);
    p.dither(a, b, l, 1, "cloth2", 0.45).rect(a + 1, b - 1, l - 2, 1, "cloth0");
  }
  if (plot.i % 3 === 1) return;
  for (let k = 0; k * 4 < c - 6; k++) {
    const y = floor + 2 + (k % 2) * 2 + Math.round(Math.sin(k * 0.5 + plot.i));
    p.rect(x0 + 3 + k * 4, y, 2, 1, "cloth2");
  }
}

/** A few blades of grass, or a field in yellow flower in a vacation. */
function paintGrassTufts(
  { p, road, random: R }: Ground,
  row: RowArea,
  plot: Plot,
  vacation: boolean,
): void {
  const x0 = Math.round(plot.x - road.cell / 2);
  const c = Math.round(road.cell);
  for (let k = 0; k < c * (vacation ? 0.7 : 0.12); k++) {
    const a = x0 + ((R() * c) | 0);
    const b = row.back + 3 + ((R() * (row.low - row.back - 4)) | 0);
    if (vacation) p.rect(a, b, 2, 1, "nano0").dot(a, b + 1, "nano2");
    else p.rect(a, b, 1, 2, "grn2").dot(a + 1, b + 1, "grn2");
  }
}

function paintRoad({ p, road, random: R }: Ground): void {
  road.each([0, road.length], (x, y, s, off) => {
    const d = Math.abs(off);
    if (d > ROAD_HALF) {
      if (d < 9) p.dot(x, y, "grn4");
      return;
    }
    p.dot(x, y, d > 6.6 ? "con3" : d > 5.6 ? "con1" : R() < 0.1 ? "asp3" : "asp2");
    if (d === 0 && ((s / 5) | 0) % 2 === 0) p.dot(x, y, "cloth1");
  });
  for (const { r, x } of roadArrows(road)) {
    for (let i = -3; i <= 3; i++) p.rect(x + 2 - Math.abs(i), road.roadY(r) + i, 2, 1, "cloth0");
  }
}

/** The small arrows on the road, where time runs to the right: their rows and left edges. */
export const roadArrows = (road: Road): { r: number; x: number }[] =>
  road.plots.flatMap((plot) => {
    const x = Math.round(plot.x + road.cell / 2);
    const isDrawn = isBig(road) || (plot.i % road.perRow) % 2 === 1;
    return isDrawn && x < road.width - 12 ? [{ r: plot.r, x: x - 1 }] : [];
  });

function paintRedAsphalt({ p, road }: Ground, range: DateRange): void {
  const stretch = road.range(range.from, range.to);
  if (!stretch) return;
  road.each(stretch, (x, y, _s, d) => {
    if (Math.abs(d) < 5.6) p.dot(x, y, (x + y) % 4 ? "rroad0" : "rroad1");
  });
}

// ---- the futon and the kerb ------------------------------------------------------------------

/** The long futon, asleep along a whole stretch, on every row of it. breathe: 0 or 1. */
export function longFuton(road: Road, [from, to]: Stretch, breathe: 0 | 1 = 0): Placed | null {
  const W = road.width;
  const dots: [x: number, y: number, along: number, d: number][] = [];
  road.each([from + 1, to - 1], (x, y, s, d) => {
    const end = Math.min(s - from - 1, to - 1 - s);
    const half = end < 6 ? ROAD_HALF * Math.sqrt(1 - (1 - end / 6) ** 2) : ROAD_HALF;
    const puff = 0.33 * Math.sin(((s - from) / 11) * Math.PI * 2);
    if (Math.abs(d) <= half + puff) dots.push([x, y, s - from, d]);
  });
  if (!dots.length) return null;
  const top = Math.min(...road.rowsOf([from + 1, to - 1]).map((r) => road.roadY(r))) - 11;
  const bottom = Math.max(...road.rowsOf([from + 1, to - 1]).map((r) => road.roadY(r))) + 11;
  const p = new Pic(W, bottom - top + 1);
  const covered = new Set(dots.map(([x, y]) => y * W + x));
  for (const [x, y, along, d] of dots) {
    const topEdge = !covered.has((y - 3) * W + x);
    const lowEdge = !covered.has((y + 3) * W + x);
    p.dot(x, y - top, quiltInk(x, y, along, d, topEdge, lowEdge, breathe));
  }
  const flower = spr(".a.a.\naAaAa\n.ana.\naAaAa\n.a.a.", { a: "nav0", A: "nav1", n: "must0" });
  for (let s = 27, k = 0; s < to - from - 8; s += 22, k++) {
    const q = road.at(from + s);
    p.put(flower, Math.round(q.x) - 2, q.y - top + (k % 2 ? 2 : -7));
  }
  return { pic: outline(p, "ink0"), x: -1, y: top - 1 };
}

/** The sheet at the head end, then stitched squares. */
function quiltInk(
  x: number,
  y: number,
  along: number,
  d: number,
  topEdge: boolean,
  lowEdge: boolean,
  breathe: number,
): string {
  const gx = (along / 11) % 1;
  const seam = Math.min(gx, 1 - gx) < 0.07 || Math.abs(d) < 0.55;
  const light =
    1.3 +
    (topEdge ? -0.85 : 0) +
    (lowEdge ? 1.1 : 0) +
    (seam ? 0.75 : 0) +
    (gx - 0.4) * 0.5 +
    breathe * 0.2;
  const l = Math.max(0, Math.min(3.95, light));
  if (along < 11) return l < 1.4 ? "cloth0" : l < 2.4 ? "cloth1" : "cloth2";
  if (along < 14) return "cloth0";
  return "fut" + Math.min(4, ditherStep(l, x, y));
}

/**
 * The orange and white kerb of the 7 days that decide the tapped day: both edges
 * of the road, on every row the days touch. Draw it over the futon, so that it
 * can be seen where the two meet.
 */
export function kerbPic(road: Road, range: DateRange): Placed | null {
  const stretch = road.range(range.from, range.to);
  if (!stretch) return null;
  const ys = road.rowsOf(stretch).map((r) => road.roadY(r));
  const top = ys[0] - 10;
  const p = new Pic(road.width, ys[ys.length - 1] + 10 - top + 1);
  road.each(stretch, (x, y, s, off) => {
    const d = Math.abs(off);
    if (d < 5 || d > 9) return;
    const block = (((s - stretch[0]) / 4) | 0) % 2;
    p.dot(x, y - top, d === 5 || d === 9 ? "ink0" : KERB_BLOCKS[block]!);
  });
  return { pic: p, x: 0, y: top };
}

/** A tunnel mouth at the edge of the picture: stone arch, dark inside, grass on top. */
function tunnelMouth(right: boolean): Pic {
  const p = new Pic(10, 25);
  for (let y = 0; y < 25; y++) {
    const width = Math.sqrt(Math.max(0, 1 - ((y - 13) / 12.5) ** 2)) * 9.5;
    for (let x = 0; x < width; x++) p.dot(right ? 9 - x : x, y, tunnelInk(width - x, y));
  }
  return p;
}

function tunnelInk(depth: number, y: number): string {
  if (depth < 1.2 || depth >= 4.4) return "ink0";
  if (depth >= 3.4) return "con4";
  if (y < 4) return "grn1";
  return (y >> 1) % 3 === 0 ? "con4" : y < 14 ? "con0" : "con2";
}

/** The tunnel mouths on the left and on the right side of the picture. */
export const tunnelMouths = /* @__PURE__ */ once(() => [tunnelMouth(false), tunnelMouth(true)]);

const signPost = (light: string, dark: string) =>
  outline(
    spr(["wW", "wW", "wW", "wW", "wW", "wW", "WW"].join("\n"), { w: light, W: dark }),
    "ink0",
  );

/** The post of a "time left" sign (wood) and of a "no time left" sign (grey). */
export const signPosts = /* @__PURE__ */ once(() => ({
  room: signPost("ceder1", "ceder3"),
  none: signPost("con2", "con4"),
}));

// ---- shops on their plots ---------------------------------------------------------------------

export type ShopPlace = { shop: TownShop; size: ShopSize; x: number; width: number };

/** Narrower than this a shop cannot carry its letter. */
const MIN_SHOP_WIDTH = 7;

/**
 * Where the shops of one day stand. Several shops share their own plot and get
 * narrower for it: they never reach into the plot of a neighbour.
 */
export function placeShops(road: Road, plot: Plot, shops: readonly TownShop[]): ShopPlace[] {
  const cx = Math.round(plot.x);
  if (shops.length === 1 && !shops[0].half) {
    const size = shopSizeFor(road.cell);
    const { width } = SHOP_SHAPES[size];
    return [{ shop: shops[0], size, x: cx - (width >> 1), width }];
  }
  const left = Math.ceil(plot.x - road.cell / 2);
  const room = Math.floor(plot.x + road.cell / 2) - left;
  const places = Math.max(2, Math.min(shops.length, Math.floor((room - 1) / (MIN_SHOP_WIDTH - 1))));
  const size = isBig(road) && (room - 1) / places >= 24 ? "medium" : "tiny";
  // small shops share the wall between them; larger ones have a gap if there is room
  const width = Math.min(SHOP_SHAPES[size].width, Math.floor((room + places - 1) / places));
  const gap =
    size === "medium"
      ? Math.max(-1, Math.min(2, Math.floor((room - places * width) / (places - 1))))
      : -1;
  const total = places * width + (places - 1) * gap;
  const start = Math.max(left, Math.min(left + room - total, cx - (total >> 1)));
  return shops.slice(0, places).map((shop, k) => {
    const place = shop.half && places === 2 ? (shop.half === "first" ? 0 : 1) : k;
    return { shop, size, x: start + place * (width + gap), width };
  });
}

// ---- everything on top of the picture ------------------------------------------------------------

export type MapMoment = {
  /** Milliseconds of idle movement (Frame.time). */
  time: number;
  /** False in still mode: nothing breathes or steams. */
  moving: boolean;
  /** The day the student tapped: it gets golden corners. */
  selected?: string | null;
  /** Where the small walker is, as a distance along the road; see walkerHome and walkerStep. */
  walker?: { at: number; walking: boolean } | null;
  /** Lamps are lit left of this dot. */
  lampsTo?: number;
  /** Only what lies between these heights is needed. */
  top?: number;
  bottom?: number;
  /** Lifts a shop that is just being built; null: not there yet. */
  lift?: (shop: TownShop, day: TownDay) => number | null;
};

/** The town map with its things, ready to draw. Drawings are made once and kept with it. */
export class TownMap {
  private readonly shops: Map<string, Pic>;
  private readonly dayByDate: Map<string, TownDay>;
  private readonly kept: { ground?: Pic; futons?: Sleeper[] };
  private kerb: Placed | null | undefined;

  constructor(
    readonly data: TownMapData,
    readonly road: Road,
    parent?: TownMap,
  ) {
    this.shops = parent?.shops ?? new Map();
    this.kept = parent?.kept ?? {};
    this.dayByDate = new Map(data.days.map((d) => [d.date, d]));
  }

  /** The same town with another frame. Cheap: only the kerb is drawn again. */
  withFrame(frame: DateRange | null): TownMap {
    return new TownMap({ ...this.data, frame }, this.road, this);
  }

  /** The large picture under everything; see mapPic. */
  get ground(): Pic {
    return (this.kept.ground ??= mapPic(this.data, this.road));
  }

  /**
   * Everything that stands on the ground, from back to front: shops and signs,
   * the futon, the kerb over its edges, its face, the walker, the tunnels.
   */
  things(m: MapMoment): Placed[] {
    const plots = this.road.plots.filter((plot) =>
      this.isNear(plot.y, this.road.rowHeight(plot.r), m),
    );
    return [
      ...plots.flatMap((plot) => this.plotThings(plot, m)),
      ...this.sleepers().flatMap(({ breaths }) => breaths[breathIndex(m)] ?? []),
      ...this.kerbThings(),
      ...this.sleepers().flatMap(({ head }) => faceThings(this.road, head, m)),
      ...this.walkerThings(m),
      ...this.tunnelThings(m),
    ].filter((thing) => this.isNear(thing.y, thing.pic.h, m));
  }

  /** The finished picture without movement, all in one grid. */
  finished(selected: string | null = null): Pic {
    const things = this.things({ time: 0, moving: false, selected });
    return stack(this.road.width, this.road.height, [
      [this.ground, 0, 0],
      ...things.map((t) => [t.pic, t.x, t.y, t.flip] as const),
    ]);
  }

  private isNear(y: number, h: number, { top = -Infinity, bottom = Infinity }: MapMoment): boolean {
    return y <= bottom && y + h >= top;
  }

  private sleepers(): Sleeper[] {
    return (this.kept.futons ??= this.data.over.flatMap(({ from, to }) => {
      const stretch = this.road.range(from, to);
      if (!stretch) return [];
      return [
        {
          head: stretch[0],
          breaths: [longFuton(this.road, stretch, 0), longFuton(this.road, stretch, 1)],
        },
      ];
    }));
  }

  private kerbThings(): Placed[] {
    if (this.kerb === undefined)
      this.kerb = this.data.frame ? kerbPic(this.road, this.data.frame) : null;
    return this.kerb ? [this.kerb] : [];
  }

  private plotThings(plot: Plot, m: MapMoment): Placed[] {
    const day = this.dayByDate.get(plot.date);
    const things = day ? this.shopThings(plot, day, m) : [];
    if (day && !day.shops.length && !day.past) {
      const post = day.room ? signPosts().room : signPosts().none;
      things.push({ pic: post, x: Math.round(plot.x) - 2, y: plot.y + this.road.floor - 8 });
    }
    if (m.selected === plot.date) things.push(this.corners(plot));
    return things;
  }

  private shopThings(plot: Plot, day: TownDay, m: MapMoment): Placed[] {
    const dark = plot.x > (m.lampsTo ?? Infinity);
    return placeShops(this.road, plot, day.shops).flatMap((place) => {
      const { shop, x } = place;
      const lift = m.lift ? m.lift(shop, day) : 0;
      if (lift === null) return [];
      const pic = this.shopPicture(place);
      const y = plot.y + this.road.floor - pic.h - Math.round(lift);
      const lit: Light = dark ? 0 : shop.done ? 1 : 2;
      const steams = m.moving && !shop.done && !isStore(shop.letter);
      return [{ pic, x, y, lit }, ...(steams ? shopSteam(plot, x + pic.w, y, m.time) : [])];
    });
  }

  private shopPicture({ shop, size, width }: ShopPlace): Pic {
    const key = [shop.color, shop.letter, shop.done, size, width].join("|");
    const kept = this.shops.get(key);
    if (kept) return kept;
    const pic = shopPic({ color: shop.color, letter: shop.letter, open: !shop.done, size, width });
    this.shops.set(key, pic);
    return pic;
  }

  /** Golden corners round the selected plot. */
  private corners(plot: Plot): Placed {
    const x0 = Math.round(plot.x - this.road.cell / 2) + 1;
    const x1 = Math.round(plot.x + this.road.cell / 2) - 1;
    const y1 = this.road.roadY(plot.r) - 10;
    return { pic: cornersPic(x1 - x0 + 1, y1 - plot.y + 2), x: x0, y: plot.y - 1, day: true };
  }

  private walkerThings({ walker, time, moving }: MapMoment): Placed[] {
    if (!walker) return [];
    const { x, y } = this.road.at(walker.at);
    if (x <= -8 || x >= this.road.width + 8) return [];
    const step = walker.walking ? ((time / 90) | 0) % 2 : moving && time % 1600 > 900 ? 1 : 0;
    return [{ pic: miniSprites()[step], x: x - 4, y: y - 8 }];
  }

  private tunnelThings(m: MapMoment): Placed[] {
    const [left, right] = tunnelMouths();
    const things: Placed[] = [];
    for (let r = 0; r < this.road.rows; r++) {
      const y = this.road.roadY(r) - 14;
      if (!this.isNear(y, 25, m)) continue;
      if (r > 0) things.push({ pic: left, x: 0, y, lit: 1 });
      if (r < this.road.rows - 1) things.push({ pic: right, x: this.road.width - 10, y, lit: 1 });
    }
    return things;
  }
}

type Sleeper = { head: number; breaths: (Placed | null)[] };

/** The futon breathes in for 1.5 seconds and out for 1.3. */
const breathIndex = ({ moving, time }: MapMoment) => (moving && time % 2800 > 1500 ? 1 : 0);

/** The sleeping face at the head end, and the letters that rise from it. */
function faceThings(road: Road, head: number, m: MapMoment): Placed[] {
  const { x, y } = road.at(head + 8);
  const things: Placed[] = [{ pic: futonFaces()[breathIndex(m)], x: x - 7, y: y - 5 }];
  const a = (m.time % 2800) / 2800;
  if (m.moving && a < 0.8)
    things.push({ pic: sleepLetters()[a < 0.4 ? 1 : 0], x: x + 5 + a * 5, y: y - 9 - a * 10 });
  return things;
}

function shopSteam(plot: Plot, right: number, roof: number, time: number): Placed[] {
  const a = (time / 2600 + plot.x * 0.13) % 1;
  if (a >= 0.6) return [];
  return [
    { pic: puffSprites()[0][a < 0.35 ? 0 : 1], x: right - 5 + a * 3, y: roof - 3 - a * 8, lit: 1 },
  ];
}

function cornersPic(w: number, h: number): Pic {
  const p = new Pic(w, h);
  for (const x of [0, w - 1]) p.rect(x, 0, 1, 5, "must0").rect(x, h - 5, 1, 5, "must0");
  for (const y of [0, h - 1]) p.rect(0, y, 5, 1, "must0").rect(w - 5, y, 5, 1, "must0");
  return p;
}

/** Where the small walker stands on a day, as a distance along the road. */
export const walkerHome = (road: Road, plot: Plot): number => plot.s - road.cell / 2 + 6;

const WALKER_PICTURE_S = 1 / 30;

/** One picture's step of the walker towards a place; still: there at once. */
export function walkerStep(
  at: number,
  goal: number,
  still = false,
  seconds = WALKER_PICTURE_S,
): { at: number; walking: boolean } {
  const way = goal - at;
  const far = Math.abs(way);
  if (still || far <= 1) return { at: still ? goal : at, walking: false };
  const pictures = seconds / WALKER_PICTURE_S;
  const step = Math.max(3 * pictures, far * (1 - 0.84 ** pictures));
  return { at: at + Math.sign(way) * Math.min(far, step), walking: true };
}

/** A futon asleep on a whole stretch, for a road outside the map: the quilt, the face and its breath. */
export function sleepingFuton(road: Road, range: DateRange, m: MapMoment): Placed[] {
  const stretch = road.range(range.from, range.to);
  if (!stretch) return [];
  const quilt = longFuton(road, stretch, breathIndex(m));
  return quilt ? [quilt, ...faceThings(road, stretch[0], m)] : [];
}

// ---- the key of the map ------------------------------------------------------------------------

/** A small plot for the key: grass with a sign, snow with its sign, bare earth, or a vacation's flowers. */
export function plotSwatch(kind: "sign" | "snow" | "flowers" | "past"): Pic {
  const p = new Pic(28, 18);
  const random = seeded(9);
  for (let x = 0; x < 28; x++) {
    const edge = Math.round(8 + 0.8 * Math.sin(x * 0.5));
    for (let y = edge; y < 18; y++) {
      const v = random();
      const [atEdge, atFoot] = [y === edge, y > 16];
      if (kind === "past") p.dot(x, y, earthInk(v, atEdge));
      else p.dot(x, y, kind === "snow" ? snowInk(v, atEdge, atFoot) : grassInk(v, atEdge));
    }
  }
  if (kind === "flowers") {
    for (let k = 0; k < 16; k++) {
      const x = (random() * 26) | 0;
      const y = 10 + ((random() * 7) | 0);
      p.rect(x, y, 2, 1, "nano0").dot(x, y + 1, "nano2");
    }
    return outlineBelow(p);
  }
  if (kind === "past") return outlineBelow(p);
  p.put(kind === "sign" ? signPosts().room : signPosts().none, 12, 7);
  p.rect(6, 1, 16, 9, "ink0").rect(7, 2, 14, 7, "ceder1").rect(7, 2, 14, 1, "ceder0");
  if (kind === "snow") p.rect(7, 2, 14, 2, "cloth0").rect(9, 4, 5, 1, "cloth0");
  return outlineBelow(p);
}

const outlineBelow = (p: Pic) => p.rect(0, 17, p.w, 1, "ink0");

/** A short piece of road between orange and white kerbs, for the key. */
export function kerbSwatch(): Pic {
  const p = new Pic(28, 15).rect(0, 0, 28, 15, "ink0").rect(0, 4, 28, 7, "asp2");
  for (let x = 0; x < 28; x++) {
    const block = KERB_BLOCKS[((x / 4) | 0) % 2]!;
    p.rect(x, 1, 1, 3, block).rect(x, 11, 1, 3, block);
  }
  for (let x = 2; x < 28; x += 10) p.rect(x, 7, 5, 1, "cloth1");
  return p;
}
