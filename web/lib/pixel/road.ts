/**
 * The geometry of the town map: plots in rows, and one long road that runs under
 * them from left to right, row after row. No drawing here, and no hours.
 */
import { addDays, daysBetween } from "@/lib/dates";

import { SHOP_SHAPES, type ShopSize } from "./shop";

export type Plot = {
  /** Number of the day, counted from the first one. */
  i: number;
  /** Number of the row. */
  r: number;
  date: string;
  /** Middle of the plot. */
  x: number;
  /** Top of the plot. */
  y: number;
  /** How far along the whole road the middle of the plot lies. */
  s: number;
};

/** A stretch of road, measured along it: where it begins and ends. */
export type Stretch = readonly [from: number, to: number];

export type RoadPlan = {
  width: number;
  /** First day, YYYY-MM-DD, and how many days follow it (itself included). */
  first: string;
  days: number;
  perRow?: number;
  /** Dots above the first row and below the last one. */
  top: number;
  bottom: number;
  /** From the top of a row to the ground its shops stand on. */
  floor: number;
  /** From the top of a row to the middle of its road. */
  toRoad: number;
  /** From the top of a row to the top of the next one. */
  rowHeight: number;
  /** Extra dots between the shops and the road, for each row: room for a second line of times. */
  extra?: readonly number[];
};

/** Free dots left of the first plot and right of the last one. */
export const MARGIN = 7;
/** Plots wider than this have room for large shops and trees. */
export const BIG_CELL = 50;
/** Each row of road goes on 8 dots into the tunnels on both sides. */
const IN_TUNNEL = 8;
/** Half the width of the road, kerb included. */
export const ROAD_HALF = 7.6;
/** From the middle of the road to the outer edge of its kerb. */
const KERB_EDGE = 9;

/** The size of a shop that has the plot to itself. */
export function shopSizeFor(cell: number): ShopSize {
  if (cell > BIG_CELL) return "large";
  return cell > 33 ? "medium" : "small";
}

/** CSS pixels the labels on the map need, whatever the size of a dot. */
export type LabelRoom = {
  plate: number;
  sign: number;
  times: number;
  /** For the keys above the first row and below the last one. */
  strip: number;
};
const USUAL_LABELS: LabelRoom = { plate: 18, sign: 40, times: 19, strip: 62 };
/** Between the kerb and the plates of the next row, in CSS pixels. */
const ROW_GAP = 6;

/**
 * The road for a screen. Its measures leave room for the labels in reading size:
 * the day plate above the roofs, the times between the shops and the kerb.
 */
export function roadPlanFor(
  grid: { unit: number; width: number },
  first: string,
  days: number,
  extra?: readonly number[],
  label: LabelRoom = USUAL_LABELS,
): RoadPlan {
  const { unit, width } = grid;
  const dots = (cssPixels: number) => Math.ceil(cssPixels / unit);
  const shape = SHOP_SHAPES[shopSizeFor((width - MARGIN * 2) / 7)];
  const roof = Math.max(shape.noodleHeight, shape.storeHeight);
  const floor = dots(label.plate) + Math.max(roof + 2, dots(label.sign) + 4);
  const toRoad = floor + dots(label.times) + KERB_EDGE;
  const rowHeight = toRoad + KERB_EDGE + dots(ROW_GAP);
  const strip = dots(label.strip);
  return { width, first, days, top: strip, bottom: strip, floor, toRoad, rowHeight, extra };
}

export class Road {
  readonly width: number;
  readonly height: number;
  readonly perRow: number;
  readonly rows: number;
  /** Width of one plot; not always a whole number. */
  readonly cell: number;
  /** From the top of a plot to the ground its shops stand on. */
  readonly floor: number;
  readonly plots: readonly Plot[];
  /** Length of the whole road. */
  readonly length: number;
  /** Length of road from one row to the next. */
  private readonly rowLength: number;
  private readonly rowTops: readonly number[];

  constructor(readonly plan: RoadPlan) {
    this.width = plan.width;
    this.perRow = plan.perRow ?? 7;
    this.rows = Math.ceil(plan.days / this.perRow);
    this.cell = (plan.width - MARGIN * 2) / this.perRow;
    this.floor = plan.floor;
    this.rowLength = plan.width + 21;
    this.length = this.rows * this.rowLength - 4;
    const tops: number[] = [];
    let y = plan.top;
    for (let r = 0; r < this.rows; r++) {
      tops.push(y);
      y += plan.rowHeight + this.extra(r);
    }
    this.rowTops = tops;
    this.height = y + plan.bottom;
    this.plots = Array.from({ length: plan.days }, (_, i) => this.makePlot(i));
  }

  private makePlot(i: number): Plot {
    const r = (i / this.perRow) | 0;
    const x = MARGIN + this.cell * ((i % this.perRow) + 0.5);
    const s = r * this.rowLength + x + IN_TUNNEL;
    return { i, r, date: addDays(this.plan.first, i), x, y: this.rowTops[r], s };
  }

  private extra(r: number): number {
    return this.plan.extra?.[r] ?? 0;
  }

  /** Top of a row. */
  rowTop(r: number): number {
    return this.rowTops[r];
  }

  /** Height of a row, with its road. */
  rowHeight(r: number): number {
    return this.plan.rowHeight + this.extra(r);
  }

  /** Middle of the road of a row. */
  roadY(r: number): number {
    return this.rowTops[r] + this.plan.toRoad + this.extra(r);
  }

  /** The plot of a date, if it is on the map. */
  plot(date: string): Plot | undefined {
    return this.plots[daysBetween(this.plan.first, date)];
  }

  /** The road that belongs to these days, cut to the map; null if none of it is on the map. */
  range(from: string, to: string): Stretch | null {
    const i = daysBetween(this.plan.first, from);
    const j = daysBetween(this.plan.first, to);
    const last = this.plots.length - 1;
    if (j < 0 || i > last || j < i) return null;
    const half = this.cell / 2;
    return [i < 0 ? 0 : this.plots[i].s - half, j > last ? this.length : this.plots[j].s + half];
  }

  /** The point at distance s along the road. */
  at(s: number): { x: number; y: number; r: number } {
    const r = this.rowAt(s);
    return { x: s - r * this.rowLength - IN_TUNNEL, y: this.roadY(r), r };
  }

  /** The rows a stretch of road touches. */
  rowsOf(stretch: Stretch): number[] {
    const first = this.rowAt(stretch[0]);
    return Array.from({ length: this.rowAt(stretch[1]) - first + 1 }, (_, k) => first + k);
  }

  private rowAt(s: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor(s / this.rowLength)));
  }

  /** Every dot of a stretch: where it is, how far along (s), how far off the middle (d). */
  each(stretch: Stretch, visit: (x: number, y: number, s: number, d: number) => void): void {
    for (const r of this.rowsOf(stretch)) {
      const start = r * this.rowLength + IN_TUNNEL;
      const x0 = Math.max(0, Math.ceil(stretch[0] - start));
      const x1 = Math.min(this.width - 1, Math.floor(stretch[1] - start));
      for (let d = -10; d <= 10; d++) {
        for (let x = x0; x <= x1; x++) visit(x, this.roadY(r) + d, x + start, d);
      }
    }
  }
}
