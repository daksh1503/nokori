/**
 * The picture of Home: the sky, the street with the student in it, and the
 * lunch box on the bench in front of us. Drawing only: what is where comes in as
 * a plan, what is happening as a moment. All sizes are dots.
 */
import { Bento, clothEar, clothPic, lidPic, sauceFish } from "@/lib/pixel/bento";
import { cupPic, pencilSprite } from "@/lib/pixel/extra";
import type { BentoFill, BentoPlaces } from "@/lib/pixel/model";
import { css, type Pic, stamp } from "@/lib/pixel/px";
import { neighbourSprites } from "@/lib/pixel/people";
import { tangerines } from "@/lib/pixel/room";
import {
  catPeeking,
  catSprites,
  mothSprites,
  puffSprites,
  sleepLetters,
  sparrowSprites,
} from "@/lib/pixel/sprites";
import { type Frame, type Grid, type Hero, Keep } from "@/lib/pixel/stage";
import {
  benchPic,
  BLOCK_BOOTH_HEIGHT,
  BLOCK_PLACES,
  blockPic,
  BOOTH_DOOR,
  openBooth,
  SQUARE_BOOTH,
  SQUARE_THINGS,
  SQUARE_WALK,
  squareLeft,
  squarePic,
  type StreetState,
} from "@/lib/pixel/street";
import { futonSprites, LYING_FUTON, lyingFuton } from "@/lib/pixel/things";
import { BLOCK_GROUND, BLOCK_WIDTH, curtainFrames, farTownPic, skyPic } from "@/lib/pixel/town";

import type { StreetLife } from "./street-life";

// ---- where things stand --------------------------------------------------------------

export type PlaceName = "settings" | "check" | "shifts" | "calendar";

/** A thing to use: its box in the street, and where the student stands before it. */
export type Place = {
  x: number;
  y: number;
  width: number;
  height: number;
  heroX: number;
  /** Upstairs: the height of the floor there. */
  floor?: number;
};

export type Street = {
  /** Rows at the top of the street that words in the sky may cover. */
  skyline: number;
  /** Where the bench begins, counted from the top of the street. */
  bench: number;
  /** The first column of the street that is seen; less than 0 on very wide screens. */
  camera: number;
  /** Where the student's feet are. */
  walk: number;
  /** Where the student rests. */
  rest: number;
  places: Record<PlaceName, Place>;
  /** The telephone box itself: its left edge, its foot and its height. */
  booth: { x: number; foot: number; height: number };
  /** Where the Big Futon sleeps, in front of the town map: its left edge and its foot. */
  futon: { x: number; foot: number };
  /** A wide but low window: the smaller heading, and less road. */
  isLow: boolean;
};

const PHONE_BENCH = 115;
const PHONE_SKYLINE = 13;
const BLOCK_BENCH = BLOCK_GROUND + 24;
/**
 * How much of the block words may cover, and how much road is left out. Tall:
 * the heading ends above the highest roof. Low: it is short enough to end
 * before that roof begins. Small: the lunch scene of the landing page, which
 * sizes its own sky; its heading may cover the roofs.
 */
const BLOCK_CUTS = {
  tall: { skyline: 32, road: 0 },
  low: { skyline: 47, road: 7 },
  small: { skyline: 70, road: 7 },
};
/** Wide windows with fewer dots than this from top to bottom are low, as on small laptops. */
const LOW_WINDOW = 265;

/** The small square of phones, in columns of the screen. */
function square(width: number): Street {
  const left = squareLeft(width);
  const thing = (x: number, width: number, height: number, heroX: number): Place => ({
    x: left + x,
    y: SQUARE_THINGS - height,
    width,
    height,
    heroX: left + heroX,
  });
  return {
    skyline: PHONE_SKYLINE,
    bench: PHONE_BENCH,
    camera: 0,
    walk: SQUARE_WALK,
    rest: left + 34,
    isLow: false,
    booth: { x: left + SQUARE_BOOTH.x, foot: SQUARE_THINGS, height: SQUARE_BOOTH.height },
    futon: { x: left + 89, foot: PHONE_BENCH - 1 },
    places: {
      settings: { x: left + 1, y: 14, width: 42, height: 29, heroX: left + 2, floor: 41 },
      check: thing(3, 34, 48, 11),
      shifts: thing(46, 38, 34, 56),
      calendar: thing(90, 38, 34, 100),
    },
  };
}

/** The whole block of wide screens, in columns of the block. */
function block(width: number, cut: keyof typeof BLOCK_CUTS): Street {
  const ground = BLOCK_GROUND + 3;
  const spare = BLOCK_WIDTH - width;
  const thing = (x: number, width: number, height: number, heroX: number): Place => ({
    x,
    y: ground - height,
    width,
    height,
    heroX,
  });
  const { door, booth, board, map } = BLOCK_PLACES;
  return {
    isLow: cut !== "tall",
    skyline: BLOCK_CUTS[cut].skyline,
    bench: BLOCK_BENCH - BLOCK_CUTS[cut].road,
    camera: spare < 0 ? Math.round(spare / 2) : Math.min(spare, width < 470 ? 26 : 40),
    walk: BLOCK_GROUND + 13,
    rest: 296,
    booth: { x: booth, foot: ground, height: BLOCK_BOOTH_HEIGHT },
    futon: { x: map - 2, foot: BLOCK_GROUND + 14 },
    places: {
      settings: thing(door - 5, 28, 42, door + 2),
      check: thing(booth - 3, 36, 60, booth + 8),
      shifts: thing(board - 2, 40, 43, board + 10),
      calendar: thing(map - 2, 40, 43, map + 10),
    },
  };
}

/** windowHeight in CSS pixels; without it the street is one picture among others on a page. */
export function streetFor(
  { wide, width, unit }: Pick<Grid, "wide" | "width" | "unit">,
  windowHeight?: number,
): Street {
  if (!wide) return square(width);
  if (windowHeight === undefined) return block(width, "small");
  return block(width, windowHeight / unit < LOW_WINDOW ? "low" : "tall");
}

export type HomePlan = {
  wide: boolean;
  width: number;
  height: number;
  street: Street;
  /** Row of the screen where the street begins. */
  top: number;
  bento: Bento;
  boxX: number;
  boxY: number;
  /** Words cover the sign over the shop, so it is left out. */
  signCovered: boolean;
  /** Where the heading ends: a column of the screen, and a row of the street. */
  heading?: { right: number; end: number };
  /** First free column of the bench beside the text box; null without room. */
  benchFree: number | null;
};

/** What is happening at this moment. */
export type HomeMoment = {
  hero: Hero;
  fill: BentoFill;
  /** 0: off the box, 1: on it. */
  lid: number;
  /** The rice ball that hops because one was just eaten or put back. */
  hopBall: number;
  hopAt: number;
  /** When all rice balls hopped one after the other. */
  rippleAt: number;
  cheerAt: number;
  /** The small thing that goes on in the street, if one does. */
  life: StreetLife;
  /** The rice ball that hops when it is the turn of the lunch box. */
  livelyBall: number;
  isSnowing: boolean;
  isEmpty: boolean;
  /** There is time left today, and it is known. */
  isOpen: boolean;
  /** Days ahead are over a limit, and that is known. */
  isOver: boolean;
  /** The Big Futon: asleep, or on its way since a moment ago. */
  futon: { leavingSince: number | null } | null;
  /** When the door of the telephone box began to open. */
  doorSince: number | null;
};

/** What the street wears; what is open and what is over comes with the moment. */
export type HomeColors = Omit<StreetState, "isOpen" | "isOver"> & { noodles?: string };

const NOODLES = "#C2410C";

const boxes = new Keep<Bento>(6);

/** The lunch box for this screen; made once for each size. */
export function bentoFor(
  places: BentoPlaces,
  { wide, width }: Pick<Grid, "wide" | "width">,
): Bento {
  const room = wide ? Math.min(230, Math.round(width * 0.42)) : Math.min(width - 3, 200);
  return boxes.get(`${places.rice}|${places.wrapped}|${room}`, () => new Bento(places, room));
}

// ---- one picture -----------------------------------------------------------------------

export function drawHome(f: Frame, plan: HomePlan, now: HomeMoment, colors: HomeColors): void {
  const { camera } = plan.street;
  drawBackground(f, plan);
  drawStreet(f, plan, { ...colors, isOpen: now.isOpen, isOver: now.isOver });
  drawBoothDoor(f, plan, now.doorSince);
  drawStreetLife(f, plan, colors, now);
  f.stage.particles.draw(f.g, f.night, { dx: -camera, dy: plan.top });
  drawStudent(f, plan, now);
  if (now.isSnowing && !f.still) drawSnow(f, plan);
  drawBench(f, plan);
  drawLunch(f, plan, now);
  f.stage.particles.draw(f.g, 0, { layer: "front" });
}

function drawBackground({ g, stage }: Frame, { wide, width, height, street, top }: HomePlan): void {
  g.drawImage(
    stage.layer(`sky${width}x${height}`, () => skyPic(width, height, wide ? 170 : 150)),
    0,
    0,
  );
  const far = stage.layer("far", farTownPic);
  const start = -Math.round(Math.max(0, street.camera) * 0.4) - 60;
  for (let x = start; x < width; x += far.width) g.drawImage(far, x, top + (wide ? 30 : -44));
}

function drawStreet({ g, stage }: Frame, plan: HomePlan, state: StreetState): void {
  const { width, top, street } = plan;
  const { slips, konbini, isOpen, isOver } = state;
  const painted = [...slips, konbini, isOpen, isOver].join();
  if (!plan.wide) {
    const key = `square${width}|${plan.signCovered}|${painted}`;
    g.drawImage(
      stage.layer(key, () => squarePic(width, state, !plan.signCovered)),
      0,
      top,
    );
    return;
  }
  const { right, end } = plan.heading ?? { right: 0, end: 0 };
  const start = street.camera < 0 ? -street.camera - BLOCK_WIDTH : -street.camera;
  for (let x = start; x < width; x += BLOCK_WIDTH) {
    const poleTop = x + POLE.x < right ? Math.max(0, end) : 0;
    const key = `block|${poleTop}|${painted}`;
    g.drawImage(
      stage.layer(key, () => blockUnderHeading(state, poleTop)),
      x,
      top,
    );
  }
}

/** The power pole with its cross arms, in columns of the block. */
const POLE = { x: 110, width: 26 };
const POLE_TOP = 6;
const WIRES = [
  [0, 24, 124, 10, 7],
  [0, 31, 124, 19, 8],
  [124, 10, 540, 14, 20],
  [124, 19, 540, 22, 22],
] as const;

/** The block with a pole that ends below the heading, so that no letter stands on it. */
function blockUnderHeading(state: StreetState, poleTop: number): Pic {
  const picture = blockPic(state);
  if (poleTop <= POLE_TOP) return picture;
  for (let y = 0; y < poleTop; y++) {
    const row = y * picture.w + POLE.x;
    picture.i.fill(0, row, row + POLE.width);
  }
  for (const [x0, y0, x1, y1, sag] of WIRES) picture.wire(x0, y0, x1, y1, sag, "ink1");
  return picture;
}

// ---- little things that live in the street ---------------------------------------------------

/** Lamps come on from the left; before that the things near them are dark. */
const lampLight = (f: Frame): 0 | 2 => (f.night === 1 && f.lamps < 0.5 ? 0 : 2);

function drawStreetLife(
  f: Frame,
  plan: HomePlan,
  colors: HomeColors,
  { life, futon }: HomeMoment,
): void {
  drawCurtain(f, plan, colors.noodles ?? NOODLES);
  if (f.night > 0.6) drawMoth(f, plan);
  else drawSparrows(f, plan, life.progress("birds", f.time), futon?.leavingSince === null);
  if (plan.wide) {
    drawFan(f, plan);
    if (f.night > 0.6) drawWashing(f, plan);
    drawCat(f, plan, life.progress("cat", f.time) !== null);
  }
  const passed = life.progress("neighbour", f.time);
  if (passed !== null) drawNeighbour(f, plan, passed);
  if (futon) drawFuton(f, plan, futon.leavingSince);
}

const DOOR_MS = 80;

/** The door folds away when the student comes. */
function drawBoothDoor({ g, stage, night }: Frame, plan: HomePlan, since: number | null): void {
  if (since === null) return;
  const { booth, camera } = plan.street;
  const step = stage.progress(since, DOOR_MS) < 1 ? 1 : 2;
  const pic = stage.pic(`booth${booth.height}|${step}`, () => openBooth(booth.height, step));
  const x = booth.x - camera - BOOTH_DOOR;
  stamp(g, pic, x, plan.top + booth.foot - booth.height, night, 2);
}

/** How much of the futon is still flat in each step while it rolls up. */
const ROLLING_UP = [1, 0.8, 0.6, 0.45];
const ROLL_MS = 450;
const HOPS_OFF = { shortestMs: 700, msADot: 6, hops: 4, high: 9 };
const BREATH_MS = { all: 2800, in: 1500 };

/** The Big Futon in front of the town map. When all is put right it rolls up and hops away. */
function drawFuton(f: Frame, { street, top, width }: HomePlan, since: number | null): void {
  const { g, stage, time, night } = f;
  const x = street.futon.x - street.camera;
  const foot = top + street.futon.foot;
  const lie = (share: number, breath: 0 | 1) => {
    const wide = Math.round(LYING_FUTON.width * share);
    const pic = stage.pic(`futon${wide}|${breath}`, () => lyingFuton(wide, breath));
    stamp(g, pic, x, foot - pic.h, night, lampLight(f));
  };
  if (since === null) return lie(1, time % BREATH_MS.all < BREATH_MS.in ? 0 : 1);
  const rolled = stage.progress(since, ROLL_MS);
  if (rolled < 1) return lie(ROLLING_UP[(rolled * ROLLING_UP.length) | 0]!, 0);
  const way = width - x;
  const ms = Math.max(HOPS_OFF.shortestMs, way * HOPS_OFF.msADot);
  const gone = stage.progress(since + ROLL_MS, ms);
  if (gone >= 1) return;
  const { nap } = futonSprites();
  const up = Math.abs(Math.sin(gone * Math.PI * HOPS_OFF.hops)) * HOPS_OFF.high;
  stamp(g, nap, Math.round(x + gone * gone * way), Math.round(foot - nap.h - up), night, 2);
}

/** Somebody on the way home, on the far side of the pavement, behind the student. */
function drawNeighbour({ g, night }: Frame, plan: HomePlan, passed: number): void {
  const steps = neighbourSprites();
  const way = (plan.width + steps[0]!.w) * passed;
  // a step for every four dots, so that the feet do not slide
  const pic = steps[((way / 4) | 0) % steps.length]!;
  const x = Math.round(way) - pic.w;
  const y = plan.top + plan.street.walk - 4;
  g.fillStyle = css("asp3", night, 0);
  g.fillRect(x + 2, y - 1, 15, 2);
  stamp(g, pic, x, y - pic.h, night, 1);
}

const FLAKES_A_DOT = 0.1;
const MOST_FLAKES = 36;

/** A few slow flakes in front of the street, none over the lunch box or the text. */
function drawSnow({ g, time, night }: Frame, { width, street, top }: HomePlan): void {
  const floor = top + street.bench;
  const flakes = Math.min(MOST_FLAKES, Math.round(width * FLAKES_A_DOT));
  g.fillStyle = css("cloth0", night, 1);
  for (let i = 0; i < flakes; i++) {
    const start = (i * 0.618) % 1;
    const speed = 7 + (i % 5) * 1.6;
    const fallen = start * floor * 3 + (time / 1000) * speed;
    const column = ((i * 0.381 + Math.floor(fallen / floor) * 0.271) % 1) * width;
    const size = i % 3 ? 1 : 2;
    const sway = Math.sin(time / 1700 + i * 2) * 3;
    g.fillRect(Math.round(column + sway), Math.round(fallen % floor), size, size);
  }
}

function drawCurtain(f: Frame, { wide, width, street, top }: HomePlan, color: string): void {
  const swing = ((f.time / 520) | 0) % 4;
  const curtain = f.stage.pic(`curtain${color}|${swing}`, () => curtainFrames(color)[swing]!);
  const [x, y] = wide ? [244 - street.camera, 107] : [squareLeft(width) + 50, 46];
  stamp(f.g, curtain, x, top + y, f.night, lampLight(f));
}

function drawMoth({ g, time, still }: Frame, { wide, width, street, top }: HomePlan): void {
  const [x, y] = wide ? [382 - street.camera, 64] : [squareLeft(width) + 36, 18];
  const a = time / 420;
  const wings = mothSprites()[still ? 0 : ((time / 130) | 0) % 2]!;
  const dx = Math.sin(a) * 9 + Math.sin(a * 2.7) * 4;
  const dy = Math.cos(a * 1.3) * 5 + Math.sin(a * 3.1) * 2;
  stamp(g, wings, Math.round(x + dx), Math.round(top + y + dy), 0, 2);
}

/** Where a bird sits on the futon of a phone, in rows of the street. */
const FUTON_BACK = PHONE_BENCH - LYING_FUTON.height - 7;

/** The birds sit; when it is their turn they pick, and then hop one after the other. */
function drawSparrows(
  { g, night }: Frame,
  { wide, width, street, top }: HomePlan,
  busy: number | null,
  hasFuton: boolean,
): void {
  const left = wide ? -street.camera : squareLeft(width);
  const beat = busy === null ? -1 : Math.floor(busy * 20);
  (wide ? [272, 280, 295] : [68, 77, 112]).forEach((x, i) => {
    const jumps = beat === 13 + i * 2;
    const picks = [1, 2, 5, 6].includes(beat - i);
    const bird = sparrowSprites()[picks ? 1 : 0]!;
    // one of them likes it warm: it sits on the futon
    const ground = hasFuton && i === 2 ? FUTON_BACK : SQUARE_WALK - 8 + (i % 2) * 3;
    const y = wide ? 31 : ground;
    stamp(g, bird, left + x - 3, top + y - (jumps ? 2 : 0), night, 2, i === 1);
  });
}

/** The fan of the noodle shop. */
function drawFan({ g, time, night }: Frame, { street, top }: HomePlan): void {
  const upright = ((time / 120) | 0) % 2 === 1;
  const x = 311 - street.camera;
  g.fillStyle = css("con5", night, 1);
  if (upright) g.fillRect(x, top + 79, 1, 3);
  else g.fillRect(x - 1, top + 80, 3, 1);
}

function drawWashing({ g, time, still, night }: Frame, { street, top }: HomePlan): void {
  const sway = still ? 0 : Math.round(Math.sin(time / 700));
  ["cloth0", "nav0", "cloth1", "pink1"].forEach((color, i) => {
    const x = 62 - street.camera + i * 9;
    g.fillStyle = css(color, night, 1);
    g.fillRect(x, top + 66, 7, 6);
    g.fillRect(x + sway, top + 72, 7, 5);
  });
}

/** Asleep by the map; now and then it sits up and looks round. */
function drawCat({ g, time, night }: Frame, { street, top }: HomePlan, isUp: boolean): void {
  const { sit, loaf } = catSprites();
  const cat = isUp ? sit[time % 1400 < 500 ? 1 : 0]! : loaf[time % 3400 > 1900 ? 1 : 0]!;
  stamp(g, cat, 329 - street.camera, top + 129 - cat.h, night, night > 0.6 ? 1 : 2);
}

// ---- the student ----------------------------------------------------------------------------------

function drawStudent(f: Frame, plan: HomePlan, { hero, cheerAt }: HomeMoment): void {
  const { g, night, time, still } = f;
  const x = Math.round(hero.x - plan.street.camera);
  const y = Math.round(plan.top + plan.street.walk + hero.y);
  const sits = hero.act === "sit" || hero.act === "asleep";
  if (sits) drawCrate(g, x, y, night);
  else if (!hero.y) {
    g.fillStyle = css("asp3", night, 0);
    g.fillRect(x + 2, y - 1, 15, 2);
  }
  const jump =
    hero.act === "cheer" ? Math.round(Math.abs(Math.sin((f.now - cheerAt) / 130)) * 7) : 0;
  const sprite = hero.sprite(time);
  stamp(g, sprite, x, y - sprite.h - jump - (sits ? 5 : 0), night, lampLight(f), hero.flip);
  if (hero.act === "asleep") drawSleep(g, x, y, still ? 0.3 : (time % 2600) / 2600, night);
}

function drawSleep(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  a: number,
  night: number,
): void {
  if (a >= 0.8) return;
  const letter = sleepLetters()[a < 0.4 ? 1 : 0]!;
  stamp(g, letter, Math.round(x + 17 + a * 5), Math.round(y - 32 - a * 11), night, 2);
}

/** A crate to sit on. */
function drawCrate(g: CanvasRenderingContext2D, x: number, y: number, night: number): void {
  g.fillStyle = css("ink0");
  g.fillRect(x + 1, y - 11, 17, 11);
  g.fillStyle = css("must1", night, 1);
  g.fillRect(x + 2, y - 10, 15, 9);
  g.fillStyle = css("must3", night, 1);
  for (let i = 0; i < 3; i++) g.fillRect(x + 4 + i * 4, y - 7, 3, 4);
}

// ---- the bench and the lunch box, close to us --------------------------------------------------------

function drawBench({ g, stage, time, night }: Frame, plan: HomePlan): void {
  const { width, height, street, top, benchFree } = plan;
  const y = top + street.bench;
  const depth = Math.max(130, height - y);
  g.drawImage(
    stage.layer(`bench${width}x${depth}`, () => benchPic(width, depth)),
    0,
    y,
  );
  g.fillStyle = css("ink0");
  g.fillRect(0, y - 1, width, 1);
  if (benchFree === null) return;
  const steam = 1 + (((time / 420) | 0) % 4);
  const cup = stage.pic(`cup${steam}`, () => cupPic(steam));
  const middle = Math.round((benchFree + width) / 2);
  stamp(g, cup, middle - 28, y + 14, night, 2);
  stamp(g, tangerines(), middle + 6, y + 22, night, 2);
  stamp(g, pencilSprite(), middle - 20, y + 40, night, 2);
  stamp(g, sauceFish(), middle + 14, y + 38, night, 2);
}

function drawLunch(f: Frame, plan: HomePlan, now: HomeMoment): void {
  const { g, stage, night, time, still } = f;
  const { bento, boxX, boxY } = plan;
  const { fill, isEmpty } = now;
  // the cat of the wide street has its own place, and is not in two at once
  const peeks = isEmpty && !plan.wide ? now.life.progress("cat", time) : null;
  if (peeks !== null) drawPeekingCat(f, boxX + bento.leafX - 22, boxY, peeks);
  const cloth = stage.pic(`cloth${bento.w}x${bento.h}`, () => clothPic(bento.w + 6, bento.h - 4));
  stamp(g, clothEar(), boxX - 6, boxY + 8, night, 2, true);
  stamp(g, cloth, boxX - 3, boxY + 7, night, 2);
  // the box stands in the light of our own lamp, so it keeps its colours at night
  bento.draw(g, boxX, boxY, fill, { hop: (k) => hopOf(k, f, now) });
  if (!still && !isEmpty && now.lid === 0) drawSteam(g, bento, boxX, boxY, time, night);
  if (now.lid > 0) drawLid(f, plan, now.lid);
}

const HOP_AFTER_CHANGE = [2, 5, 3, 1, 0];
const HOP_AT_REST = [2, 4, 3, 0, 1, 2, 0];
const RIPPLE_MS = 300;

function hopOf(k: number, f: Frame, now: HomeMoment): number {
  if (f.still || now.isEmpty) return 0;
  const ripple = f.now - now.rippleAt - k * 34;
  if (ripple < RIPPLE_MS) f.stage.stir(RIPPLE_MS);
  if (ripple >= 0 && ripple < RIPPLE_MS)
    return Math.round(Math.sin((ripple / RIPPLE_MS) * Math.PI) * 8);
  const changed = f.now - now.hopAt;
  if (k === now.hopBall && changed < 240) return HOP_AFTER_CHANGE[(changed / 48) | 0] ?? 0;
  const rests = k === now.livelyBall ? now.life.progress("ball", f.time) : null;
  return rests === null ? 0 : (HOP_AT_REST[Math.floor(rests * HOP_AT_REST.length)] ?? 0);
}

function drawSteam(
  g: CanvasRenderingContext2D,
  bento: Bento,
  boxX: number,
  boxY: number,
  time: number,
  night: number,
): void {
  for (let i = 0; i < 3 && 14 + i * 34 < bento.leafX; i++) {
    // each of the three rises, and then there is nothing for a while
    const q = ((time / (6100 + i * 900) + i / 3) % 1) * 2.4;
    if (q >= 0.85) continue;
    const puff = puffSprites()[q < 0.5 ? 0 : 1]![q < 0.3 ? 0 : q < 0.6 ? 1 : 2]!;
    const x = boxX + 14 + i * 34 + Math.sin(q * 5 + i) * 3;
    stamp(g, puff, Math.round(x), Math.round(boxY - 1 - q * 13), night, 2);
  }
}

/** A cat looks into the empty box from behind. */
function drawPeekingCat({ g, time, night }: Frame, x: number, boxY: number, done: number): void {
  const up = Math.round(Math.min(8, done * 90, (1 - done) * 90));
  const cat = catPeeking()[time % 1900 > 1700 ? 1 : 0]!;
  stamp(g, cat, x + (done > 0.5 ? 1 : 0), boxY - up, night, 2);
}

function drawLid({ g, stage }: Frame, { bento, boxX, boxY, width }: HomePlan, lid: number): void {
  const picture = stage.pic(`lid${bento.w}x${bento.insideHeight}`, () =>
    lidPic(bento.w, bento.insideHeight + 2),
  );
  const off = 1 - lid;
  const x = boxX + Math.round(off * off * (width - boxX + 10));
  const lift = Math.round(Math.sin(Math.min(1, off * 1.4) * Math.PI) * 9);
  stamp(g, picture, x, boxY - 1 - lift, 0, 2);
}

/** Where rice ball k lies on the screen. */
export function bentoSpot({ bento, boxX, boxY }: HomePlan, k: number): { x: number; y: number } {
  const { rice } = bento.places;
  const [x, y] = bento.riceAt(Math.max(0, Math.min(rice - 1, k)));
  return { x: boxX + x, y: boxY + y };
}
