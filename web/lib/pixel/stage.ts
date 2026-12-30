/**
 * The runtime behind every scene: the pixel grid, a canvas, one frame loop, day
 * and night, the student's walk, small flying things and the circle wipe. It
 * knows nothing of React or of the screens. Everything a Stage starts ends with
 * destroy(), and in still mode every picture is the finished one.
 */
import { heroSprites } from "./people";
import { type Light, Pic, css, seeded, stamp } from "./px";
import { puffSprites } from "./sprites";

// ---- the pixel grid ------------------------------------------------------------------

export type Grid = {
  /** From 1000 px: the wide street. */
  wide: boolean;
  /** CSS pixels to one dot (--u). */
  unit: number;
  /** Size of the area in dots, rounded up. */
  width: number;
  height: number;
};

export const WIDE_FROM = 1000;
export const NARROW_BELOW = 370;

/**
 * The grid for an area of this many CSS pixels. "map" is the calendar map, finer
 * on phones. ratio is devicePixelRatio: a dot is a whole number of the screen's
 * own pixels, so on a sharp screen it can be 7/3 CSS pixels and still be crisp.
 */
export function measureGrid(
  cssWidth: number,
  cssHeight: number,
  kind: "scene" | "map" = "scene",
  ratio = 1,
): Grid {
  const wide = cssWidth >= WIDE_FROM;
  const fit = wide
    ? Math.min(cssWidth / 426, cssHeight / 236)
    : Math.min(cssWidth / 128, cssHeight / 268);
  const sharpness = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  let unit = Math.max(2, Math.floor(fit * sharpness) / sharpness);
  if (kind === "map" && !wide) unit = cssWidth < NARROW_BELOW ? 1.5 : 2;
  // the tiny bit less keeps 350 / (7 / 3) at 150 dots, whatever the last digit is
  const dots = (cssPixels: number) => Math.ceil(cssPixels / unit - 1e-6);
  return { wide, unit, width: dots(cssWidth), height: dots(cssHeight) };
}

/**
 * Gives a canvas one pixel for each dot and shows it unit times as large, with
 * hard edges. Returns its pen, or null where there is no canvas.
 */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  unit: number,
): CanvasRenderingContext2D | null {
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width * unit}px`;
  canvas.style.height = `${height * unit}px`;
  canvas.style.imageRendering = "pixelated";
  const g = canvas.getContext("2d");
  if (g) g.imageSmoothingEnabled = false;
  return g;
}

// ---- time ------------------------------------------------------------------------------

/** Where a stage gets its time from. Tests pass their own. */
export type StageClock = {
  now(): number;
  requestFrame(run: (now: number) => void): number;
  cancelFrame(id: number): void;
  setTimer(run: () => void, ms: number): number;
  clearTimer(id: number): void;
};

export const browserClock = (): StageClock => ({
  now: () => performance.now(),
  requestFrame: (run) => window.requestAnimationFrame(run),
  cancelFrame: (id) => window.cancelAnimationFrame(id),
  setTimer: (run, ms) => window.setTimeout(run, ms),
  clearTimer: (id) => window.clearTimeout(id),
});

/** Timers that all end together. After close() nothing starts any more. */
export class Timers {
  private readonly running = new Map<number, () => void>();
  private closed = false;

  constructor(private readonly clock: StageClock) {}

  get now(): number {
    return this.clock.now();
  }

  /** Runs something later. Returns a function that calls it off. */
  after(ms: number, run: () => void, whenCancelled: () => void = () => {}): () => void {
    if (this.closed) {
      whenCancelled();
      return () => {};
    }
    const id = this.clock.setTimer(() => {
      this.running.delete(id);
      run();
    }, ms);
    const cancel = () => {
      if (!this.running.delete(id)) return;
      this.clock.clearTimer(id);
      whenCancelled();
    };
    this.running.set(id, cancel);
    return cancel;
  }

  /** Waits. True after the time has passed, false if the timers were closed before that. */
  wait(ms: number): Promise<boolean> {
    return new Promise((resolve) => {
      this.after(
        ms,
        () => resolve(true),
        () => resolve(false),
      );
    });
  }

  close(): void {
    this.closed = true;
    for (const cancel of [...this.running.values()]) cancel();
  }

  /** How many are still running. */
  get size(): number {
    return this.running.size;
  }
}

/** Pictures a second while something moves. */
export const MAX_FPS = 30;
/** Pictures a second at rest: breathing, steam and snow need no more. */
export const REST_FPS = 10;

/** Lets at most `fps` pictures a second through, however fast the screen is. */
export class FrameGate {
  private period: number;
  private next = -Infinity;

  constructor(fps = MAX_FPS) {
    this.period = 1000 / fps;
  }

  /** Another speed from now on. When it gets faster, the next picture is due at once. */
  setPace(fps: number): void {
    const period = 1000 / fps;
    if (period < this.period) this.next = -Infinity;
    this.period = period;
  }

  /** Milliseconds until the next picture. */
  wait(now: number): number {
    return Math.max(0, this.next - now);
  }

  /** Is it time for a picture? A frame may come 1 ms early: screens are not exact. */
  isDue(now: number): boolean {
    if (now < this.next - 1) return false;
    const late = now - this.next > this.period;
    this.next = (late ? now : this.next) + this.period;
    return true;
  }
}

/** Keeps the newest things made, up to a limit; the one used longest ago goes first. */
export class Keep<T> {
  private readonly items = new Map<string, T>();

  constructor(private readonly limit: number) {}

  get(key: string, make: () => T): T {
    const kept = this.items.get(key);
    const item = kept === undefined ? make() : kept;
    this.items.delete(key);
    this.items.set(key, item);
    if (this.items.size > this.limit) {
      const oldest = this.items.keys().next();
      if (!oldest.done) this.items.delete(oldest.value);
    }
    return item;
  }

  clear(): void {
    this.items.clear();
  }

  get size(): number {
    return this.items.size;
  }
}

// ---- the stage ----------------------------------------------------------------------------

/** What a scene needs to draw one picture. */
export type Frame = {
  g: CanvasRenderingContext2D;
  stage: Stage;
  /** Clock time, for movements that began at a certain moment (Stage.progress). */
  now: number;
  /** Milliseconds of idle movement so far; stands at 0 in still mode. */
  time: number;
  /** Seconds since the last picture; 0 in still mode. */
  dt: number;
  /** 0 day to 1 night, in eighths. */
  night: number;
  /** Share of the lamps that are on, from the left. */
  lamps: number;
  still: boolean;
};

export type StageOptions = {
  canvas: HTMLCanvasElement;
  /** Size in dots and CSS pixels to a dot; a Grid fits. */
  size: Pick<Grid, "width" | "height" | "unit">;
  draw: (frame: Frame) => void;
  /** Begin at night. */
  dark?: boolean;
  /** No movement: prefers-reduced-motion, or movement switched off. */
  still?: boolean;
  /** For repeatable chance (Stage.random). */
  seed?: number;
  clock?: StageClock;
};

/** Asked for again with every picture, so a movement stays at full speed to its end. */
const STIR_MS = 100;
const SKY_STEPS = 8;
const SKY_STEP_MS = 62;
const LAMP_STEPS = [0.12, 0.3, 0.45, 0.62, 0.8, 1];
const LAMP_STEP_MS = 85;
/** Longest step of idle time between two pictures: at rest they are 100 ms apart. */
const LONGEST_STEP_S = 0.25;
/** A frame of the screen comes this much earlier or later than a timer. */
const ONE_FRAME_MS = 17;

/** Lamps are lit left of this dot, in a picture of this width. */
export const lampsTo = (lamps: number, width: number): number =>
  lamps >= 1 ? Infinity : lamps * width;

/**
 * One canvas with its loop. Create it, call start(), and destroy() at the end.
 * The loop runs only while the canvas can be seen, and never in still mode:
 * there, call redraw() after a change. It idles at REST_FPS until something
 * stirs it: progress(), a walk and flying things do that by themselves.
 */
export class Stage {
  readonly timers: Timers;
  readonly particles = new Particles();
  readonly random: () => number;
  night: number;
  lamps = 1;

  private readonly canvas: HTMLCanvasElement;
  private readonly clock: StageClock;
  private readonly drawFrame: (frame: Frame) => void;
  private readonly gate = new FrameGate(REST_FPS);
  private readonly pics = new Keep<Pic>(60);
  private readonly layers = new Keep<HTMLCanvasElement>(32);
  private g: CanvasRenderingContext2D | null;
  private observer: IntersectionObserver | null = null;
  private frameId: number | null = null;
  /** At rest the loop sleeps between two pictures instead of asking for every frame. */
  private napId: number | null = null;
  private stirredUntil = -Infinity;
  private wasStirred = false;
  private covered = false;
  private waiting: ((isSeen: boolean) => void)[] = [];
  private started = false;
  private destroyed = false;
  private onScreen = true;
  private isStill: boolean;
  private goal: 0 | 1;
  private turnCount = 0;
  private skipCount = 0;
  private time = 0;
  private lastPicture: number | null = null;

  constructor(o: StageOptions) {
    this.canvas = o.canvas;
    this.clock = o.clock ?? browserClock();
    this.drawFrame = o.draw;
    this.isStill = o.still ?? false;
    this.goal = o.dark ? 1 : 0;
    this.night = this.goal;
    this.random = seeded(o.seed ?? 7);
    this.timers = new Timers(this.clock);
    this.g = fitCanvas(this.canvas, o.size.width, o.size.height, o.size.unit);
  }

  /** Draws the first picture at once and lets the loop run. */
  start(): void {
    if (this.started || this.destroyed) return;
    this.started = true;
    this.canvas.ownerDocument.addEventListener("visibilitychange", this.update);
    if (typeof IntersectionObserver !== "undefined") {
      this.observer = new IntersectionObserver((entries) => {
        this.onScreen = entries[entries.length - 1]?.isIntersecting ?? true;
        this.update();
      });
      this.observer.observe(this.canvas);
    }
    this.redraw();
    this.update();
  }

  /** Ends the loop, all timers and everything that listens. */
  destroy(): void {
    this.destroyed = true;
    this.timers.close();
    this.cancelFrame();
    this.tellWaiting(false);
    this.observer?.disconnect();
    this.observer = null;
    this.canvas.ownerDocument.removeEventListener("visibilitychange", this.update);
    this.particles.clear();
    this.pics.clear();
    this.layers.clear();
  }

  get still(): boolean {
    return this.isStill;
  }

  /** Movement off or on. Off: everything that moves is finished at once. */
  setStill(still: boolean): void {
    if (this.destroyed || still === this.isStill) return;
    this.isStill = still;
    if (still) {
      this.skip();
      this.finishTurn();
      this.particles.clear();
    }
    this.redraw();
    this.update();
  }

  resize(size: Pick<Grid, "width" | "height" | "unit">): void {
    if (this.destroyed) return;
    this.g = fitCanvas(this.canvas, size.width, size.height, size.unit);
    this.pics.clear();
    this.layers.clear();
    this.redraw();
  }

  /** Draws one picture now. */
  redraw(): void {
    this.paint(0);
  }

  get now(): number {
    return this.clock.now();
  }

  /** Something moves for so long: until then the pictures come at full speed. */
  stir(ms: number): void {
    this.stirredUntil = Math.max(this.stirredUntil, this.now + ms);
    if (this.napId === null) return;
    this.cancelFrame();
    this.update();
  }

  /**
   * A sheet lies over the whole picture: nothing is drawn until it is gone.
   * What must be seen happening waits for whenSeen().
   */
  setCovered(covered: boolean): void {
    if (this.destroyed || covered === this.covered) return;
    this.covered = covered;
    if (!covered) {
      this.redraw();
      this.tellWaiting(true);
    }
    this.update();
  }

  /** True at once, or as soon as no sheet lies over the picture; false if the stage ends first. */
  whenSeen(): Promise<boolean> {
    if (this.destroyed || !this.covered) return Promise.resolve(!this.destroyed);
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private tellWaiting(isSeen: boolean): void {
    for (const tell of this.waiting.splice(0)) tell(isSeen);
  }

  /** How much of a movement is done, 0 to 1. In still mode it is always done. */
  progress(startedAt: number, ms: number): number {
    if (this.isStill) return 1;
    const done = Math.max(0, Math.min(1, (this.now - startedAt) / ms));
    if (done < 1) this.stir(STIR_MS);
    return done;
  }

  /** A tap: walks and wipes that are on their way end at once. */
  skip(): void {
    this.skipCount++;
  }

  /** Returns a check that turns true when somebody taps, or when movement is switched off. */
  watchSkip(): () => boolean {
    const since = this.skipCount;
    return () => this.isStill || this.skipCount !== since;
  }

  /** A drawing that is made once for this stage. The key must name all that it depends on. */
  pic(key: string, make: () => Pic): Pic {
    return this.pics.get(key, make);
  }

  /** The same drawing coloured for the light of this moment, for large pictures. */
  layer(key: string, make: () => Pic): HTMLCanvasElement {
    const { night } = this;
    const lamps = night === 0 ? 1 : this.lamps;
    return this.layers.get(`${key}|${night}|${lamps}`, () => {
      const pic = this.pic(key, make);
      return pic.draw(night, lampsTo(lamps, pic.w));
    });
  }

  /**
   * Day to night or back. The sky turns in eight steps; at night the lamps then
   * come on from left to right. True when it got there, false if another turn
   * began or the stage ended.
   */
  async turn(dark: boolean): Promise<boolean> {
    const goal = dark ? 1 : 0;
    if (goal === this.goal) return true;
    this.goal = goal;
    const count = ++this.turnCount;
    if (this.isStill) {
      this.finishTurn();
      this.redraw();
      return true;
    }
    const waited = (ms: number) => {
      this.stir(ms + STIR_MS);
      return this.timers.wait(ms).then((passed) => passed && count === this.turnCount);
    };
    if (dark) this.lamps = 0;
    for (let step = Math.round(this.night * SKY_STEPS); step !== goal * SKY_STEPS;) {
      step += dark ? 1 : -1;
      this.night = step / SKY_STEPS;
      if (!(await waited(SKY_STEP_MS))) return false;
    }
    for (const lamps of dark ? LAMP_STEPS : []) {
      if (!(await waited(LAMP_STEP_MS))) return false;
      this.lamps = lamps;
    }
    this.lamps = 1;
    return true;
  }

  private finishTurn(): void {
    this.turnCount++;
    this.night = this.goal;
    this.lamps = 1;
  }

  private get shouldRun(): boolean {
    const seen = this.onScreen && !this.covered && !this.canvas.ownerDocument.hidden;
    return this.started && !this.destroyed && !this.isStill && seen;
  }

  /** Starts or stops the loop, whatever fits now. */
  private readonly update = (): void => {
    if (!this.shouldRun) {
      this.cancelFrame();
      this.lastPicture = null;
      return;
    }
    if (this.frameId !== null || this.napId !== null) return;
    this.gate.setPace(this.isStirred ? MAX_FPS : REST_FPS);
    const nap = this.isStirred ? 0 : this.gate.wait(this.now) - ONE_FRAME_MS;
    if (nap <= 0) {
      this.frameId = this.clock.requestFrame(this.onFrame);
      return;
    }
    this.napId = this.clock.setTimer(() => {
      this.napId = null;
      if (this.shouldRun) this.frameId = this.clock.requestFrame(this.onFrame);
    }, nap);
  };

  private get isStirred(): boolean {
    return this.now < this.stirredUntil || this.particles.hasFast;
  }

  private readonly onFrame = (now: number): void => {
    this.frameId = null;
    const stirred = this.isStirred;
    this.gate.setPace(stirred ? MAX_FPS : REST_FPS);
    if (this.gate.isDue(now)) {
      const dt = this.stepSince(now, stirred);
      this.wasStirred = stirred;
      this.lastPicture = now;
      this.time += dt * 1000;
      this.particles.update(dt);
      this.paint(dt);
    }
    this.update();
  };

  /** Seconds since the last picture. A movement that begins now does not begin with a leap. */
  private stepSince(now: number, stirred: boolean): number {
    if (this.lastPicture === null) return 0;
    const longest = stirred && !this.wasStirred ? 1 / MAX_FPS : LONGEST_STEP_S;
    return Math.max(0, Math.min(longest, (now - this.lastPicture) / 1000));
  }

  private cancelFrame(): void {
    if (this.frameId !== null) this.clock.cancelFrame(this.frameId);
    if (this.napId !== null) this.clock.clearTimer(this.napId);
    this.frameId = null;
    this.napId = null;
  }

  private paint(dt: number): void {
    if (!this.g || !this.started || this.destroyed) return;
    this.drawFrame({
      g: this.g,
      stage: this,
      now: this.now,
      time: this.isStill ? 0 : this.time,
      dt: this.isStill ? 0 : dt,
      night: this.night,
      lamps: this.lamps,
      still: this.isStill,
    });
  }
}

// ---- little things that fly -------------------------------------------------------------------

export type Particle = {
  x: number;
  y: number;
  /** Dots a second. */
  vx: number;
  vy: number;
  gravity?: number;
  /** Seconds it lives. */
  life: number;
  /** Seconds before it appears. */
  delay?: number;
  /** What it looks like: a cloud of steam, a sprite, or a square in a palette colour. */
  look: "puff" | Pic | { color: string; size: number; shrinks?: boolean };
  /** Its light at night. */
  lit?: Light;
  /** Which pass draws it: "world" (default) moves with the street, "front" stays before it. */
  layer?: "world" | "front";
};

type Flying = Particle & { age: number };

export class Particles {
  private flying: Flying[] = [];

  add(particle: Particle): void {
    this.flying.push({ ...particle, age: -(particle.delay ?? 0) });
  }

  /** Steam from a roof or a bowl; fast: a short jet. */
  addPuff(x: number, y: number, random: () => number, fast = false): void {
    const vx = 2 + random() * 3;
    this.add({ x, y, vx, vy: fast ? -16 : -8, life: fast ? 0.9 : 2.4, look: "puff", lit: 1 });
  }

  update(dt: number): void {
    for (const p of this.flying) {
      p.age += dt;
      if (p.age < 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity ?? 0) * dt;
    }
    this.flying = this.flying.filter((p) => p.age < p.life);
  }

  /** dx, dy: from the particles' own places to the canvas. */
  draw(
    g: CanvasRenderingContext2D,
    night: number,
    o: { layer?: "world" | "front"; dx?: number; dy?: number } = {},
  ): void {
    for (const p of this.flying) {
      if (p.age < 0 || (p.layer ?? "world") !== (o.layer ?? "world")) continue;
      drawParticle(g, p, p.x + (o.dx ?? 0), p.y + (o.dy ?? 0), night);
    }
  }

  clear(): void {
    this.flying = [];
  }

  get size(): number {
    return this.flying.length;
  }

  /** Something flies that is not just steam: it needs every picture. */
  get hasFast(): boolean {
    return this.flying.some((p) => p.look !== "puff");
  }
}

function drawParticle(
  g: CanvasRenderingContext2D,
  { look, age, life, lit = 2 }: Flying,
  x: number,
  y: number,
  night: number,
): void {
  const a = age / life;
  if (look === "puff") {
    const puff = puffSprites()[Math.min(3, (a * 4) | 0)][Math.min(2, (a * 3) | 0)];
    stamp(g, puff, x, y, night, lit);
  } else if (look instanceof Pic) stamp(g, look, x, y, night, lit);
  else {
    const size = look.shrinks && a >= 0.5 ? look.size - 1 : look.size;
    g.fillStyle = css(look.color, night, lit);
    g.fillRect(Math.round(x), Math.round(y), size, size);
  }
}

// ---- the student ----------------------------------------------------------------------------------

export type HeroAct =
  | "front"
  | "walk"
  | "sit"
  | "tired"
  | "asleep"
  | "cheer"
  | "happy"
  | "wave"
  | "eat"
  | "back"
  | "tumble";

const HERO_STEP_MS = 28;
const DOTS_A_SECOND = 60;

/** How somebody walks. */
export type Walk = {
  /** The walk takes no longer than this. */
  maxMs?: number;
  dotsASecond?: number;
  /** A stroll at rest: it does not ask for more pictures than the idle ones. */
  calm?: boolean;
};

/** Starts and stops softly: 0 to 1. */
function softStep(a: number): number {
  if (a < 0.15) return (a * a) / 0.255;
  if (a > 0.85) return 1 - ((1 - a) * (1 - a)) / 0.255;
  return (a - 0.075) / 0.85;
}

/** The student: walks, hops, rests. Draw sprite() at (x, y). */
export class Hero {
  y = 0;
  act: HeroAct = "front";
  /** Looks to the left. */
  flip = false;
  private moveCount = 0;

  constructor(
    private readonly stage: Stage,
    public x = 0,
  ) {}

  /** Ends a movement where the student is now. */
  stop(): void {
    this.moveCount++;
  }

  /** Walks to x. True on arrival; false if something else came between. */
  walk(
    to: number,
    { maxMs = Infinity, dotsASecond = DOTS_A_SECOND, calm = false }: Walk = {},
  ): Promise<boolean> {
    const from = this.x;
    const way = Math.abs(to - from);
    if (!this.stage.still && way >= 1) {
      this.act = "walk";
      this.flip = to < from;
    }
    const ms = way < 1 ? 0 : Math.min(maxMs, (way / dotsASecond) * 1000);
    const place = (a: number) => {
      this.x = from + (to - from) * softStep(a);
    };
    return this.move(ms, place, calm);
  }

  /** Jumps to a place, `up` dots high. */
  hop(x: number, y: number, ms = 260, up = 14): Promise<boolean> {
    const from = { x: this.x, y: this.y };
    if (!this.stage.still) {
      this.act = "tumble";
      this.flip = x < from.x;
    }
    return this.move(ms, (a) => {
      this.x = from.x + (x - from.x) * a;
      this.y = from.y + (y - from.y) * a - (a < 1 ? Math.sin(a * Math.PI) * up : 0);
    });
  }

  private async move(ms: number, place: (a: number) => void, calm = false): Promise<boolean> {
    const count = ++this.moveCount;
    // a tap ends what is in the way; a stroll is not
    const skipped = calm ? () => this.stage.still : this.stage.watchSkip();
    const start = this.stage.now;
    if (ms > 0 && !calm) this.stage.stir(ms + STIR_MS);
    while (ms > 0 && !skipped()) {
      if (!(await this.stage.timers.wait(HERO_STEP_MS)) || count !== this.moveCount) return false;
      const a = (this.stage.now - start) / ms;
      if (a >= 1) break;
      if (!skipped()) place(a);
    }
    place(1);
    return true;
  }

  /** The picture for this moment of idle time. At time 0 the student is at rest. */
  sprite(time: number): Pic {
    const poses = heroSprites();
    const breath = time % 1900 > 1100 ? 1 : 0;
    const blinks = time % 4700 > 4520;
    switch (this.act) {
      case "walk":
        return poses.walk[((time / 95) | 0) % 6];
      case "eat":
        return poses.eat[((time / 160) | 0) % 2];
      case "back":
        return poses.back[breath];
      case "asleep":
        return poses.asleep[time % 2600 > 1500 ? 1 : 0];
      case "wave":
        return time % 700 > 350 ? poses.wave[0] : poses.happy[0];
      case "cheer":
      case "happy":
      case "tumble":
        return poses[this.act][0];
      case "sit":
      case "tired":
      case "front":
        return poses[this.act][blinks ? 2 : breath];
    }
  }
}

// ---- the circle wipe --------------------------------------------------------------------------------

export type Point = { x: number; y: number };

/**
 * One picture of the wipe: the canvas is dark except for a circle round the
 * centre. open: 0 closed to 1 open. The circle grows in steps of two dots.
 */
export function iris(
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
  centre: Point,
  open: number,
): void {
  g.clearRect(0, 0, width, height);
  if (open >= 1) return;
  const farX = Math.max(centre.x, width - centre.x);
  const farY = Math.max(centre.y, height - centre.y);
  const radius = (Math.hypot(farX, farY) + 4) * open;
  g.fillStyle = css("ink0");
  if (radius < 1) {
    g.fillRect(0, 0, width, height);
    return;
  }
  for (let y = 0; y < height; y += 2) {
    const dy = y + 1 - centre.y;
    const half = Math.abs(dy) < radius ? Math.sqrt(radius * radius - dy * dy) & ~1 : 0;
    if (!half) g.fillRect(0, y, width, 2);
    else {
      g.fillRect(0, y, Math.round(centre.x - half), 2);
      g.fillRect(Math.round(centre.x + half), y, width, 2);
    }
  }
}

const IRIS_STEPS = 8;
/** Closing is quicker than opening: the way out must not be felt as waiting. */
export const IRIS_MS = { closed: 160, open: 210 };

/**
 * Plays the wipe on a canvas in eight steps; a slow device leaves steps out and
 * is not later. The last step is drawn at once when isSkipped says so
 * (Stage.watchSkip). False if the timers ended first; then the canvas is
 * cleared, so that it can never stay dark.
 */
export async function playIris(
  g: CanvasRenderingContext2D,
  o: {
    width: number;
    height: number;
    centre: Point;
    to: "open" | "closed";
    timers: Timers;
    isSkipped?: () => boolean;
  },
): Promise<boolean> {
  const show = (open: number) => iris(g, o.width, o.height, o.centre, open);
  const ms = IRIS_MS[o.to];
  const start = o.timers.now;
  const stepNow = () => 1 + Math.floor(((o.timers.now - start) / ms) * IRIS_STEPS);
  for (let step = 1; step < IRIS_STEPS && !o.isSkipped?.(); step = stepNow()) {
    const t = step / IRIS_STEPS;
    show((o.to === "open" ? t : 1 - t) ** 1.6);
    if (!(await o.timers.wait(ms / IRIS_STEPS))) {
      show(1);
      return false;
    }
  }
  show(o.to === "open" ? 1 : 0);
  return true;
}
