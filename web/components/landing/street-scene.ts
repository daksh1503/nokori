import type { Status } from "@/lib/api";
import { landingRoadPic } from "@/lib/pixel/extra";
import { backStreetPic } from "@/lib/pixel/houses";
import { css, stamp, type Pic } from "@/lib/pixel/px";
import { shopPic, type ShopSize } from "@/lib/pixel/shop";
import { sleepLetters, treeSprites } from "@/lib/pixel/sprites";
import { Hero, type Frame, type Grid, type Stage } from "@/lib/pixel/stage";
import { futonSprites } from "@/lib/pixel/things";
import { drawFarTown } from "@/lib/pixel/far";
import { farTownPic, skyPic } from "@/lib/pixel/town";

import {
  FRAME_DAYS,
  frameLeft,
  streetLayout,
  streetShift,
  type StreetLayout,
} from "./street-layout";
import type { SceneModule } from "./use-lazy-scene";

/*
 * The landing street: one plot for each day, a shop for each shift, and a frame
 * seven days wide. When the days in it are over the limit, the futon falls on it.
 */

export type StreetView = {
  days: readonly { shop: { color: string; letter: string } | null }[];
  /** Where the frame is, in days; whole numbers when it stands. */
  at: number;
  walking: boolean;
  /** Of the 7 days in the frame. */
  status: Status;
  /** The kerb, in dots from the top. */
  ground: number;
  /** Where the words above the street end, in dots. */
  sky: number;
  /** Nothing idles. */
  stopped: boolean;
};

const KERB: Record<Status, string> = { ok: "grn1", caution: "curbO0", over: "rroad0" };
const FALL_MS = 330;
const LAND_MS = 140;
const JUMP_MS = 240;
/** Asked for with every picture while the frame walks. */
const FULL_SPEED_MS = 100;

/** What the scene keeps between two pictures. */
type Memory = { stage: Stage; hero: Hero; futonSince: number | null };

type Place = {
  frame: Frame;
  grid: Grid;
  view: StreetView;
  layout: StreetLayout;
  /** The frame: its left edge, its width and its top. */
  fx: number;
  fw: number;
  ft: number;
};

export const makePainter: SceneModule<StreetView>["makePainter"] = (stage) => {
  const memory: Memory = { stage, hero: new Hero(stage), futonSince: null };
  return (frame, grid, view) => {
    keepFuton(memory, view);
    if (view.walking) stage.stir(FULL_SPEED_MS);
    const layout = streetLayout(grid, view.days.length);
    const place: Place = {
      frame,
      grid,
      view,
      layout,
      fx: frameLeft(layout, view.at) - 2,
      fw: layout.cell * FRAME_DAYS + 4,
      ft: view.ground - (grid.wide ? 47 : 38),
    };
    paintBackground(place);
    paintDays(place);
    paintFrame(place);
    paintHero(memory, place);
    paintFuton(memory, place);
  };
};

function keepFuton(memory: Memory, { status, walking }: StreetView): void {
  const { stage } = memory;
  if (status !== "over") memory.futonSince = null;
  else if (memory.futonSince === null && !walking) memory.futonSince = stage.now;
}

function paintBackground({ frame, grid, view, layout }: Place): void {
  const { g, stage } = frame;
  const { width: W, height: H, wide } = grid;
  const { ground } = view;
  const size = `${W}x${H}|${ground}`;
  g.drawImage(
    stage.layer(`sky${size}`, () => skyPic(W, H, ground + 10)),
    0,
    0,
  );
  drawFarTown(g, stage.layer("far", farTownPic), {
    width: W,
    y: ground - 112,
    shift: 20 + Math.round(view.at * 4),
  });
  g.drawImage(
    stage.layer(`road${size}`, () => landingRoadPic(W, H, ground)),
    0,
    0,
  );
  if (!wide) return;
  const street = stage.layer(`street${W}`, () => backStreetPic(W + 40));
  g.drawImage(street, -20 - streetShift(layout, view.at), ground + 2 - street.height);
}

const shopSize = (cell: number): ShopSize => (cell >= 28 ? "medium" : cell > 20 ? "small" : "tiny");

function paintDays({ frame, grid, view, layout }: Place): void {
  const { g, stage, night } = frame;
  const { cell } = layout;
  view.days.forEach(({ shop }, i) => {
    const x = layout.left + i * cell - streetShift(layout, view.at);
    if (x < -cell || x > grid.width) return;
    const inside = i >= view.at - 0.4 && i <= view.at + FRAME_DAYS - 0.6;
    const pic = shop ? shopOf(stage, shop, cell) : treeSprites()[i % 2]!;
    stamp(g, pic, x + ((cell - pic.w) >> 1), view.ground + 3 - pic.h, night, inside ? 2 : 0);
  });
}

function shopOf(stage: Stage, shop: { color: string; letter: string }, cell: number): Pic {
  return stage.pic(`shop${shop.color}${shop.letter}${cell}`, () =>
    shopPic({ ...shop, open: true, size: shopSize(cell), width: Math.max(17, cell - 1) }),
  );
}

/** The wooden frame, and under it the kerb in the colour of the answer. */
function paintFrame({ frame, view, layout, fx, fw, ft }: Place): void {
  const { g, night, time } = frame;
  const { ground, status } = view;
  const step = view.walking ? ((time / 90) | 0) % 2 : 0;
  const top = ft - step;
  const bar = (ink: string, x: number, y: number, w: number, h: number, light = 0) => {
    g.fillStyle = css(ink, light);
    g.fillRect(x, y, w, h);
  };
  bar(KERB[status], fx + 2, ground + 9, layout.cell * FRAME_DAYS, 5, night);
  bar("ink0", fx + 2, ground + 14, layout.cell * FRAME_DAYS, 1);
  const wood = status === "over" ? "red1" : "ceder1";
  for (const [ink, inset] of [
    ["ink0", 0],
    [wood, 1],
  ] as const) {
    const thick = 5 - inset * 2;
    const high = ground + 9 - top - inset;
    bar(ink, fx + inset, top + inset, fw - inset * 2, thick);
    bar(ink, fx + inset, top + inset, thick, high);
    bar(ink, fx + fw - 5 + inset, top + inset, thick, high);
  }
  bar("ceder0", fx + 2, top + 1, fw - 4, 1);
}

/**
 * On a wide street the student pushes the frame. On a narrow one they walk along
 * on top of it, and jump down before the futon lands there.
 */
function paintHero({ hero, futonSince }: Memory, { frame, grid, view, fx, ft }: Place): void {
  hero.act = view.walking ? "walk" : view.status === "over" ? "tired" : "front";
  const sprite = hero.sprite(view.stopped && !view.walking ? 0 : frame.time);
  const street = view.ground + 12;
  const jumped = futonSince === null ? 0 : frame.stage.progress(futonSince, JUMP_MS);
  const [x, foot] = grid.wide
    ? [fx - 21, street]
    : [fx + 6, Math.round(ft + 1 + (street - ft - 1) * jumped * jumped)];
  stamp(frame.g, sprite, x, foot - sprite.h, frame.night, 2);
}

function paintFuton({ futonSince }: Memory, { frame, view, fx, fw, ft }: Place): void {
  if (futonSince === null) return;
  const { g, stage, still, now, night, time } = frame;
  const futon = futonSprites();
  const since = still ? Infinity : now - futonSince;
  const right = fx + fw - 5;
  const put = (pic: Pic, up = 0) => stamp(g, pic, right - pic.w, ft + 3 - pic.h - up, night, 2);
  if (since < FALL_MS) {
    const fallen = stage.progress(futonSince, FALL_MS);
    put(futon.fall, Math.round((1 - fallen * fallen) * ft));
    return;
  }
  const canStand = ft - view.sky > futon.stand[0]!.h;
  if (canStand && since >= FALL_MS + LAND_MS) {
    const breath = !view.stopped && time % 2600 > 1500 ? 1 : 0;
    put(futon.stand[time % 5200 > 4500 ? 2 : breath]!);
    return;
  }
  put(futon.land);
  const a = (time % 2800) / 2800;
  if (view.stopped || still || a > 0.8) return;
  const letter = sleepLetters()[a < 0.4 ? 1 : 0]!;
  stamp(g, letter, right - 14 + a * 6, ft - 44 - a * 12, night, 2);
}
