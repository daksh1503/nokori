import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { heroSprites } from "@/lib/pixel/people";
import {
  type Frame,
  FrameGate,
  Hero,
  IRIS_MS,
  Keep,
  MAX_FPS,
  REST_FPS,
  Stage,
  type StageClock,
  type StageOptions,
  Timers,
  iris,
  lampsTo,
  measureGrid,
  playIris,
} from "@/lib/pixel/stage";

/** Time that only moves when the test says so. */
class FakeClock implements StageClock {
  time = 1000;
  frames = new Map<number, (now: number) => void>();
  timers = new Map<number, { at: number; run: () => void }>();
  private id = 0;

  now = () => this.time;
  requestFrame = (run: (now: number) => void) => {
    this.frames.set(++this.id, run);
    return this.id;
  };
  cancelFrame = (id: number) => void this.frames.delete(id);
  setTimer = (run: () => void, ms: number) => {
    this.timers.set(++this.id, { at: this.time + ms, run });
    return this.id;
  };
  clearTimer = (id: number) => void this.timers.delete(id);

  /** Lets time pass, with a screen that shows `hz` pictures a second. */
  async pass(ms: number, hz = 60) {
    const end = this.time + ms;
    while (this.time < end) {
      this.time = Math.min(end, this.time + 1000 / hz);
      for (const [id, timer] of [...this.timers]) {
        if (timer.at <= this.time && this.timers.delete(id)) timer.run();
      }
      const frames = [...this.frames.values()];
      this.frames.clear();
      frames.forEach((run) => run(this.time));
      for (let i = 0; i < 6; i++) await Promise.resolve();
    }
  }
}

const pen = () => ({ clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: "" });
const asPen = (p: ReturnType<typeof pen>) => p as unknown as CanvasRenderingContext2D;

let clock: FakeClock;
let seen: Frame[];
let stages: Stage[];

function makeStage(o: Partial<StageOptions> = {}): Stage {
  const canvas = document.createElement("canvas");
  const size = { width: 130, height: 200, unit: 3 };
  const draw = (frame: Frame) => void seen.push({ ...frame });
  const stage = new Stage({ canvas, size, draw, clock, ...o });
  stages.push(stage);
  return stage;
}

beforeEach(() => {
  clock = new FakeClock();
  seen = [];
  stages = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(asPen(pen()) as never);
});

afterEach(() => {
  stages.forEach((stage) => stage.destroy());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the pixel grid", () => {
  it.each([
    [390, 844, "scene", { wide: false, unit: 3, width: 130, height: 282 }],
    [320, 568, "scene", { wide: false, unit: 2, width: 160, height: 284 }],
    [390, 844, "map", { wide: false, unit: 2, width: 195, height: 422 }],
    [370, 800, "map", { wide: false, unit: 2, width: 185, height: 400 }],
    [369, 800, "map", { wide: false, unit: 1.5, width: 246, height: 534 }],
    [999, 800, "scene", { wide: false, unit: 2, width: 500, height: 400 }],
    [1000, 800, "scene", { wide: true, unit: 2, width: 500, height: 400 }],
    [1440, 900, "map", { wide: true, unit: 3, width: 480, height: 300 }],
  ] as const)("fits %i × %i (%s)", (w, h, kind, grid) => {
    expect(measureGrid(w, h, kind)).toEqual(grid);
  });

  it.each([
    [390, 844, 3, 3],
    [390, 664, 3, 7 / 3],
    [390, 664, 2, 2],
    [390, 664, 1, 2],
    [390, 664, undefined, 2],
    [390, 844, 1, 3],
    [390, 844, 2, 3],
    [1440, 900, 1, 3],
    [1440, 900, 2, 3],
    [256, 536, 3, 2], // exactly the smallest unit
    [320, 480, 3, 2], // less than fits: the smallest unit stays 2
    [390, 844, 0, 3],
    [390, 844, NaN, 3],
    [390, 844, -2, 3],
    [390, 844, Infinity, 3],
  ])("%i × %i at %s device pixels has the unit %f", (w, h, ratio, unit) => {
    expect(measureGrid(w, h, "scene", ratio).unit).toBe(unit);
  });

  it("covers the area with whole dots at a broken unit", () => {
    expect(measureGrid(390, 664, "scene", 3)).toMatchObject({ width: 168, height: 285 });
    expect(measureGrid(350, 664, "scene", 3)).toMatchObject({ unit: 7 / 3, width: 150 });
  });

  it("keeps the map's own units on a sharp phone", () => {
    expect(measureGrid(390, 664, "map", 3).unit).toBe(2);
    expect(measureGrid(360, 664, "map", 3).unit).toBe(1.5);
  });
});

describe("the frame gate", () => {
  it.each([24, 30, 60, 65, 75, 90, 100, 120, 144, 240])("lets at most 30 of %i through", (hz) => {
    const gate = new FrameGate();
    let pictures = 0;
    for (let k = 0; k < hz * 10; k++) if (gate.isDue(5000 + (k * 1000) / hz)) pictures++;
    expect(pictures).toBeLessThanOrEqual(301);
    expect(pictures).toBeGreaterThanOrEqual(Math.min(hz, 30) * 10 - 5);
  });

  it("does not hurry after a pause", () => {
    const gate = new FrameGate();
    expect(gate.isDue(0)).toBe(true);
    expect(gate.isDue(5000)).toBe(true);
    expect(gate.isDue(5010)).toBe(false);
    expect(gate.isDue(5034)).toBe(true);
  });

  it("changes its pace: a faster one is due at once, a slower one is not", () => {
    const gate = new FrameGate(REST_FPS);
    expect(gate.isDue(0)).toBe(true);
    expect(gate.wait(40)).toBe(60);
    gate.setPace(MAX_FPS);
    expect(gate.wait(40)).toBe(0);
    expect(gate.isDue(40)).toBe(true);
    gate.setPace(REST_FPS);
    expect(gate.isDue(50)).toBe(false);
  });
});

describe("the loop", () => {
  it.each([60, 120])(
    "draws at once, then idles at 8 to 12 pictures a second (%i Hz)",
    async (hz) => {
      makeStage().start();
      expect(seen).toHaveLength(1);
      await clock.pass(10_000, hz);
      expect(seen.length).toBeGreaterThanOrEqual(80);
      expect(seen.length).toBeLessThanOrEqual(120);
      // idle time is real time
      expect(seen.at(-1)!.time).toBeGreaterThan(9500);
    },
  );

  it("sleeps between two pictures at rest", async () => {
    makeStage().start();
    await clock.pass(20);
    expect([clock.frames.size, clock.timers.size]).toEqual([0, 1]);
  });

  it("wakes at once when something stirs it, for as long as asked", async () => {
    const stage = makeStage();
    stage.start();
    await clock.pass(1040);
    const idle = seen.length;
    stage.stir(1000);
    await clock.pass(17);
    expect(seen).toHaveLength(idle + 1);
    await clock.pass(983);
    const stirred = seen.length - idle;
    expect(stirred).toBeGreaterThanOrEqual(27);
    expect(stirred).toBeLessThanOrEqual(31);
    await clock.pass(1000);
    expect(seen.length - idle - stirred).toBeLessThanOrEqual(12);
  });

  it("does not begin a movement with a leap", async () => {
    const stage = makeStage();
    stage.start();
    await clock.pass(1090);
    const before = seen.length;
    stage.stir(200);
    await clock.pass(200);
    expect(Math.max(...seen.slice(before).map((f) => f.dt))).toBeLessThan(0.06);
  });

  it("draws nothing under a sheet, and at once when it is gone", async () => {
    const stage = makeStage();
    stage.start();
    stage.setCovered(true);
    const covered = seen.length;
    const wait = stage.whenSeen();
    await clock.pass(5000);
    expect(seen).toHaveLength(covered);
    stage.setCovered(false);
    expect(seen).toHaveLength(covered + 1);
    expect(await wait).toBe(true);
    expect(await stage.whenSeen()).toBe(true);
  });

  it("lets nobody wait for a picture that is gone", async () => {
    const stage = makeStage();
    stage.setCovered(true);
    const wait = stage.whenSeen();
    stage.destroy();
    expect(await wait).toBe(false);
    expect(await stage.whenSeen()).toBe(false);
  });

  it("stops while the tab is hidden and goes on without a jump", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    makeStage().start();
    await clock.pass(500);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(clock.frames.size + clock.timers.size).toBe(0);
    const { length } = seen;
    const { time } = seen.at(-1)!;
    await clock.pass(60_000, 10);
    expect(seen).toHaveLength(length);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await clock.pass(100);
    expect(seen.length).toBeGreaterThan(length);
    expect(seen.at(-1)!.time - time).toBeLessThan(260);
  });

  it("stops while the canvas is off screen", async () => {
    let tell: (isIntersecting: boolean) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(run: (entries: { isIntersecting: boolean }[]) => void) {
          tell = (isIntersecting) => run([{ isIntersecting }]);
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    const stage = makeStage();
    stage.start();
    expect(clock.frames.size).toBe(1);
    tell(false);
    expect(clock.frames.size).toBe(0);
    tell(true);
    expect(clock.frames.size).toBe(1);
    stage.destroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});

describe("day and night", () => {
  it("turns the sky in eight steps, then lights the lamps one by one", async () => {
    const stage = makeStage();
    stage.start();
    const done = stage.turn(true);
    await clock.pass(1500);
    expect(await done).toBe(true);
    const nights = [...new Set(seen.map((f) => f.night))];
    expect(nights).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => n / 8));
    const lamps = seen.filter((f) => f.night > 0).map((f) => f.lamps);
    expect(lamps).toEqual([...lamps].sort((a, b) => a - b));
    expect(new Set(lamps).size).toBeGreaterThanOrEqual(6);
    expect([stage.night, stage.lamps]).toEqual([1, 1]);
  });

  it("can turn back half way", async () => {
    const stage = makeStage();
    stage.start();
    const first = stage.turn(true);
    await clock.pass(200);
    const second = stage.turn(false);
    await clock.pass(1500);
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect([stage.night, stage.lamps]).toEqual([0, 1]);
  });

  it("knows how far the lamps are lit", () => {
    expect(lampsTo(1, 100)).toBe(Infinity);
    expect(lampsTo(0.3, 100)).toBe(30);
  });
});

describe("the student", () => {
  it("walks there step by step and rests", async () => {
    const stage = makeStage();
    stage.start();
    const hero = new Hero(stage, 10);
    const done = hero.walk(40);
    await clock.pass(250);
    expect(hero.act).toBe("walk");
    expect(hero.x).toBeGreaterThan(10);
    expect(hero.x).toBeLessThan(40);
    await clock.pass(500);
    expect(await done).toBe(true);
    expect(hero.x).toBe(40);
  });

  it("strolls without asking for more pictures, and no tap makes it jump", async () => {
    const stage = makeStage();
    stage.start();
    const hero = new Hero(stage);
    const done = hero.walk(44, { dotsASecond: 22, calm: true });
    await clock.pass(1000);
    expect(seen.length).toBeLessThanOrEqual(12);
    stage.skip();
    await clock.pass(100);
    expect(hero.x).toBeLessThan(40);
    await clock.pass(1000);
    expect(await done).toBe(true);
  });

  it("is there at once after a tap, and gives way to a new walk", async () => {
    const stage = makeStage();
    stage.start();
    const hero = new Hero(stage);
    const long = hero.walk(500);
    await clock.pass(100);
    stage.skip();
    await clock.pass(40);
    expect(await long).toBe(true);
    expect(hero.x).toBe(500);
    const left = hero.walk(0);
    await clock.pass(100);
    const right = hero.walk(500, { maxMs: 200 });
    await clock.pass(300);
    expect(await left).toBe(false);
    expect(await right).toBe(true);
  });

  it("lands exactly after a hop", async () => {
    const stage = makeStage();
    stage.start();
    const hero = new Hero(stage, 5);
    const done = hero.hop(20, -30, 190, 10);
    await clock.pass(300);
    expect(await done).toBe(true);
    expect([hero.x, hero.y, hero.act]).toEqual([20, -30, "tumble"]);
  });

  it("breathes and blinks", () => {
    const hero = new Hero(makeStage());
    const { front } = heroSprites();
    expect([0, 1200, 4600].map((t) => front.indexOf(hero.sprite(t)))).toEqual([0, 1, 2]);
  });
});

describe("still mode", () => {
  it("draws the finished picture once and starts nothing", async () => {
    const stage = makeStage({ still: true });
    stage.start();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ time: 0, dt: 0, still: true, lamps: 1 });
    expect(stage.progress(clock.now(), 5000)).toBe(1);
    await clock.pass(1000);
    expect(seen).toHaveLength(1);
    expect(clock.frames.size + clock.timers.size).toBe(0);
  });

  it("turns, walks and hops at once", async () => {
    const stage = makeStage({ still: true });
    stage.start();
    const hero = new Hero(stage);
    expect(await stage.turn(true)).toBe(true);
    expect(await hero.walk(80)).toBe(true);
    expect(await hero.hop(90, -5)).toBe(true);
    expect([hero.x, hero.y, hero.act]).toEqual([90, -5, "front"]);
    expect(seen.at(-1)).toMatchObject({ night: 1, lamps: 1 });
    expect(clock.timers.size).toBe(0);
  });

  it("finishes everything when movement is switched off", async () => {
    const stage = makeStage();
    stage.start();
    const hero = new Hero(stage);
    void stage.turn(true);
    const walk = hero.walk(500);
    stage.particles.addPuff(0, 0, stage.random);
    await clock.pass(100);
    stage.setStill(true);
    expect(seen.at(-1)).toMatchObject({ night: 1, lamps: 1, time: 0, still: true });
    expect([stage.particles.size, clock.frames.size]).toEqual([0, 0]);
    await clock.pass(50);
    expect(await walk).toBe(true);
    expect(hero.x).toBe(500);
  });
});

describe("destroy", () => {
  it("leaves nothing running", async () => {
    const remove = vi.spyOn(document, "removeEventListener");
    const stage = makeStage();
    stage.start();
    const hero = new Hero(stage);
    const waits = [stage.turn(true), hero.walk(500), stage.timers.wait(9999)];
    stage.timers.after(50, () => seen.push(null as never));
    await clock.pass(100);
    stage.destroy();
    const { length } = seen;
    expect(await Promise.all(waits)).toEqual([false, false, false]);
    expect([clock.frames.size, clock.timers.size, stage.timers.size]).toEqual([0, 0, 0]);
    expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    document.dispatchEvent(new Event("visibilitychange"));
    stage.setStill(true);
    stage.redraw();
    stage.start();
    await clock.pass(500);
    expect(seen).toHaveLength(length);
    expect(await stage.timers.wait(10)).toBe(false);
    expect(await hero.walk(300)).toBe(false);
    expect(clock.frames.size + clock.timers.size).toBe(0);
  });

  it("can be called twice, or before the start", () => {
    const stage = makeStage();
    stage.destroy();
    stage.destroy();
    stage.start();
    expect(seen).toHaveLength(0);
  });
});

describe("small things", () => {
  it("particles fly, fall and end", () => {
    const { particles } = makeStage();
    const look = { color: "gohan0", size: 2 };
    particles.add({ x: 0, y: 0, vx: 10, vy: 0, gravity: 100, life: 0.5, look });
    particles.add({ x: 0, y: 0, vx: 0, vy: 0, life: 0.5, delay: 0.4, look, layer: "front" });
    particles.update(0.1);
    const g = pen();
    particles.draw(asPen(g), 0, { dx: 5 });
    expect(g.fillRect.mock.calls).toEqual([[6, 0, 2, 2]]);
    particles.draw(asPen(g), 0, { layer: "front" });
    expect(g.fillRect).toHaveBeenCalledOnce();
    particles.update(0.45);
    expect(particles.size).toBe(1);
  });

  it("keeps the newest pictures only", () => {
    const keep = new Keep<number>(2);
    const make = vi.fn(() => 1);
    for (const key of ["a", "b", "a", "c", "a", "b"]) keep.get(key, make);
    expect(keep.size).toBe(2);
    expect(make).toHaveBeenCalledTimes(4);
  });

  it("the wipe is open, round or closed", () => {
    const g = pen();
    iris(asPen(g), 20, 10, { x: 10, y: 5 }, 1);
    expect(g.fillRect).not.toHaveBeenCalled();
    iris(asPen(g), 20, 10, { x: 10, y: 5 }, 0);
    expect(g.fillRect.mock.calls).toEqual([[0, 0, 20, 10]]);
  });

  it.each([60, 30, 12])(
    "the wipe closes in time on a device with %i pictures a second",
    async (hz) => {
      const timers = new Timers(clock);
      const g = pen();
      let isOver = false;
      const o = { width: 20, height: 10, centre: { x: 10, y: 5 }, timers };
      void playIris(asPen(g), { ...o, to: "closed" }).then(() => (isOver = true));
      await clock.pass(IRIS_MS.closed + 1000 / hz, hz);
      expect(isOver).toBe(true);
    },
  );

  it("the wipe plays, can be skipped, and never leaves the canvas dark", async () => {
    const g = pen();
    const timers = new Timers(clock);
    const o = { width: 20, height: 10, centre: { x: 10, y: 5 }, timers };
    const closed = playIris(asPen(g), { ...o, to: "closed" });
    await clock.pass(400);
    expect(await closed).toBe(true);
    expect(g.fillRect).toHaveBeenLastCalledWith(0, 0, 20, 10);
    const skipped = pen();
    expect(await playIris(asPen(skipped), { ...o, to: "open", isSkipped: () => true })).toBe(true);
    expect(skipped.fillRect).not.toHaveBeenCalled();
    const cut = pen();
    const ended = playIris(asPen(cut), { ...o, to: "closed" });
    timers.close();
    expect(await ended).toBe(false);
    expect(cut.clearRect.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
      cut.fillRect.mock.invocationCallOrder.at(-1)!,
    );
  });
});
