/**
 * What happens on Home over time: the opening, the student's walks and moods,
 * and the rice balls that leave or come back after a change. It holds the moment
 * that home-scene.ts draws. Every amount it is given comes from the API.
 */
import { riceSprites } from "@/lib/pixel/bento";
import type { BentoFill } from "@/lib/pixel/model";
import { Hero, type HeroAct, IRIS_MS, type Point, type Stage, type Walk } from "@/lib/pixel/stage";

import { bentoSpot, type HomeMoment, type HomePlan, type PlaceName } from "./home-scene";
import { EMPTY_BOX, type Energy, halvesBetween, stepTowards } from "./lunch-box";
import { type Happening, StreetLife } from "./street-life";

export type HomeFacts = {
  fill: BentoFill;
  energy: Energy;
  /** Days ahead are over a limit. */
  isOver?: boolean;
};
export type HomeChange = "added" | "changed" | "removed";

const RESTING: Record<Energy, HeroAct> = {
  brisk: "front",
  tired: "tired",
  spent: "sit",
  asleep: "asleep",
};

const WALK_IN_MS = 1500;
const LID_DELAY_MS = 450;
const LID_MS = 550;
/** The lid over old hours goes on and off faster than the first time. */
const COVER_MS = 220;
/** The whole change is over in less than a second, however many rice balls move. */
const CHANGE_MS = 850;
const LONGEST_STEP_MS = 80;
const MOST_STEPS = 24;
/** A sheet that is on its way out is gone by then. */
const SHEET_CLOSES_MS = 300;
/** So long the last rice ball is still in the air. */
const LAST_FLIGHT_MS = 500;
/** To the telephone box: its circle closes at once. */
const TO_BOOTH = { dotsASecond: 330, maxMs: 160 };
/** To a thing that leads somewhere: a near one is reached at once, a far one in time. */
const TO_THING = { dotsASecond: 330, maxMs: 300 };
const HOP_UP_MS = 130;
/** Back from a thing: nobody waits for this walk. */
const FROM_THING = { dotsASecond: 110, maxMs: 1000 };
const STROLL = { dotsASecond: 22, calm: true };
const LOOK_AROUND_MS = 1400;
/** Steam comes after pauses that are never the same. */
const STEAM_AFTER_MS = 1500;
const STEAM_UNEVEN_MS = 2800;

const easeInOut = (a: number) => a * a * (3 - 2 * a);

export class HomePlay implements HomeMoment {
  readonly hero: Hero;
  fill: BentoFill = EMPTY_BOX;
  lid = 1;
  hopBall = -1;
  hopAt = -Infinity;
  rippleAt = -Infinity;
  cheerAt = -Infinity;
  /** The rice ball that hops now and then. */
  livelyBall = 0;
  readonly life: StreetLife;

  futon: HomeMoment["futon"] = null;
  doorSince: number | null = null;

  private plan: HomePlan | null = null;
  private facts: HomeFacts | null = null;
  /** The lid lies on rice that may be out of date. */
  private covered = false;
  private change: HomeChange | null = null;
  private changeCount = 0;
  /** Changes that are being played, or wait to be seen. */
  private playing = 0;
  private actCount = 0;
  private busy = false;
  private waiting: (() => void)[] = [];
  private smokesAt = 0;
  private breathedAt = 0;

  /** isFirst: the app was just opened, so the student is not in the street yet. */
  constructor(
    readonly stage: Stage,
    private isFirst: boolean,
  ) {
    this.hero = new Hero(stage);
    this.life = new StreetLife(() => stage.random());
  }

  /** Nothing can be worked today: snow falls, as it lies on such days on the map. */
  get isSnowing(): boolean {
    const energy = this.facts?.energy;
    return energy === "spent" || energy === "asleep";
  }

  get isOpen(): boolean {
    const energy = this.facts?.energy;
    return !this.covered && (energy === "brisk" || energy === "tired");
  }

  get isOver(): boolean {
    return !this.covered && this.facts?.isOver === true;
  }

  /** There is not a grain of rice in the open box. */
  get isEmpty(): boolean {
    const { rice, half, crumbs } = this.fill;
    return this.lid === 0 && rice === 0 && !half && !crumbs;
  }

  /** The size of the screen, before each picture. */
  setPlan(plan: HomePlan): void {
    const before = this.plan;
    this.plan = plan;
    this.life.width = plan.width;
    if (this.isFirst && !this.stage.still) this.hero.x = plan.street.camera - 24;
    else if (before?.street.rest !== plan.street.rest) {
      this.hero.stop();
      this.busy = false;
      this.settle();
    }
  }

  /**
   * New answers of the API: the first ones open the box, later ones change it. The
   * same answers again bring only the `change`, when that is told after the hours.
   */
  show(facts: HomeFacts, change: HomeChange | null): void {
    const known = this.facts !== null;
    const wasCovered = this.covered;
    const hadFuton = this.facts?.isOver === true;
    this.covered = false;
    const isNews = facts !== this.facts;
    this.facts = facts;
    if (isNews) void this.moveFuton(hadFuton);
    if (this.stage.still || !known) {
      const opens = this.isFirst && !this.stage.still;
      this.fill = facts.fill;
      this.isFirst = false;
      if (opens) void this.open();
      else {
        this.lid = 0;
        this.settle();
      }
      return;
    }
    this.change = change ?? this.change;
    this.playing++;
    void Promise.all([wasCovered ? this.uncover() : this.moveRice(), this.react()]).then(() => {
      this.playing--;
      if (this.playing === 0) this.tellMoved();
    });
  }

  /**
   * Resolves when the next change has been seen: the rice has moved, the student has
   * eaten. At once when a sheet stays open over the street: then nothing is seen.
   */
  async whenMoved(): Promise<void> {
    const { stage } = this;
    if (stage.still) return;
    const moved = new Promise<void>((resolve) => this.waiting.push(resolve));
    const closed = stage.timers.wait(SHEET_CLOSES_MS).then(() => false);
    if (!(await Promise.race([stage.whenSeen(), closed]))) return;
    await moved;
    await stage.timers.wait(LAST_FLIGHT_MS);
  }

  private tellMoved(): void {
    for (const tell of this.waiting.splice(0)) tell();
  }

  /** The futon sleeps while days are over a limit; after the last of them it goes, once. */
  private async moveFuton(hadFuton: boolean): Promise<void> {
    if (this.isOver) this.futon = { leavingSince: null };
    else if (!hadFuton || this.stage.still) this.futon = null;
    else if ((await this.stage.whenSeen()) && !this.isOver && !this.covered)
      this.futon = { leavingSince: this.stage.now };
  }

  /** New hours are being counted: the lid hides the old ones until they are here. */
  cover(): void {
    if (!this.facts || this.covered) return;
    this.covered = true;
    this.futon = null;
    this.changeCount++;
    if (this.stage.still) this.lid = 1;
    else void this.putLidOn();
  }

  /** Loading failed: nothing is known any more, so the lid goes on and the student waits. */
  waitHere(): void {
    this.isFirst = false;
    this.covered = false;
    this.facts = null;
    this.futon = null;
    this.tellMoved();
    this.changeCount++;
    this.fill = EMPTY_BOX;
    this.lid = 1;
    this.settle();
  }

  /** Movement was switched off: everything stands where it would have ended. */
  finish(): void {
    this.changeCount++;
    this.actCount++;
    this.hero.stop();
    this.busy = false;
    this.doorSince = null;
    this.futon = this.isOver ? { leavingSince: null } : null;
    this.tellMoved();
    if (this.facts) {
      this.fill = this.facts.fill;
      this.lid = this.covered ? 1 : 0;
    }
    this.settle();
  }

  // ---- the first time: the student walks in, the lid slides off. A tap ends it.

  private async open(): Promise<void> {
    if (!this.plan) return;
    this.busy = true;
    void this.liftLid();
    if (this.stage.night === 1) void this.lightLamps();
    const arrived = await this.hero.walk(this.plan.street.rest, { maxMs: WALK_IN_MS });
    if (!arrived) return;
    this.busy = false;
    this.settle();
  }

  private async liftLid(): Promise<void> {
    await this.play(LID_DELAY_MS + LID_MS, (ms) => {
      if (this.facts && !this.covered)
        this.lid = 1 - easeInOut(Math.max(0, (ms - LID_DELAY_MS) / LID_MS));
    });
    if (!this.facts || this.covered) return;
    this.lid = 0;
    this.rippleAt = this.stage.now;
  }

  private async putLidOn(): Promise<void> {
    const from = this.lid;
    await this.play(COVER_MS, (ms) => {
      if (this.covered) this.lid = from + (1 - from) * easeInOut(ms / COVER_MS);
    });
    if (this.covered) this.lid = 1;
  }

  /** The lid comes off, and then the rice changes, so that the change is seen. */
  private async uncover(): Promise<void> {
    if (!(await this.stage.whenSeen())) return;
    const from = this.lid;
    await this.play(COVER_MS, (ms) => {
      if (this.facts && !this.covered) this.lid = from * (1 - easeInOut(ms / COVER_MS));
    });
    if (!this.facts || this.covered) return;
    this.lid = 0;
    await this.moveRice();
  }

  private async lightLamps(): Promise<void> {
    await this.play(1350, (ms) => {
      this.stage.lamps = Math.floor((ms / 1350) * 7) / 7;
    });
    this.stage.lamps = 1;
  }

  /** Calls step with the time gone by, until the end or a tap. */
  private async play(length: number, step: (ms: number) => void): Promise<void> {
    const { stage } = this;
    const skipped = stage.watchSkip();
    const start = stage.now;
    while (!skipped() && stage.now - start < length) {
      stage.stir(100);
      step(stage.now - start);
      if (!(await stage.timers.wait(30))) return;
    }
  }

  // ---- after a change ------------------------------------------------------------------

  /** After a sheet that hid the street, too: the student sees the rice go, and why. */
  private async moveRice(): Promise<void> {
    const count = ++this.changeCount;
    const { stage } = this;
    if (!(await stage.whenSeen()) || count !== this.changeCount) return;
    const skipped = stage.watchSkip();
    const target = () => this.facts!.fill;
    const halves = halvesBetween(this.fill, target());
    const stride = Math.max(1, Math.ceil(halves / MOST_STEPS));
    const pause = Math.min(LONGEST_STEP_MS, CHANGE_MS / Math.max(1, halves / stride));
    while (!skipped() && halvesBetween(this.fill, target()) > 0) {
      const next = stepTowards(this.fill, target(), stride);
      this.throwRice(this.fill, next);
      this.fill = next;
      if (!(await stage.timers.wait(pause)) || count !== this.changeCount) return;
    }
    this.fill = target();
  }

  /** Crumbs fly, and the half just eaten flies to the student. */
  private throwRice(before: BentoFill, after: BentoFill): void {
    const eaten = halvesBetween(after, EMPTY_BOX) < halvesBetween(before, EMPTY_BOX);
    const ball = (eaten ? before : after).rice;
    this.hopBall = ball;
    this.hopAt = this.stage.now;
    if (!this.plan) return;
    const { x, y } = bentoSpot(this.plan, ball);
    const { particles, random } = this.stage;
    for (let c = 0; c < (eaten ? 4 : 2); c++)
      particles.add({
        x: x + 6,
        y: y + 5,
        vx: (random() - 0.5) * 60,
        vy: -30 - random() * 40,
        gravity: 190,
        life: 0.55,
        look: { color: "gohan0", size: c % 2 ? 1 : 2 },
        layer: "front",
      });
    if (!eaten || !before.half) return;
    const toStudent = this.hero.x - this.plan.street.camera - x;
    particles.add({
      x,
      y,
      vx: toStudent * 1.6,
      vy: -120,
      gravity: 190,
      life: 0.42,
      look: riceSprites().half,
      layer: "front",
    });
  }

  private async react(): Promise<void> {
    if (!(await this.stage.whenSeen())) return;
    const { change } = this;
    this.change = null;
    this.life.hush();
    const awake = this.facts?.energy !== "asleep";
    if (change === "added") await this.actFor("eat", 700);
    else if (change === "removed" && awake) {
      this.cheerAt = this.stage.now;
      await this.actFor("cheer", 900);
    } else if (!this.busy && !this.isStrolling) this.settle();
  }

  private get isStrolling(): boolean {
    const about = this.hero.act === "walk" || this.hero.act === "back";
    return about && this.facts?.energy === "brisk";
  }

  private async actFor(act: HeroAct, ms: number): Promise<void> {
    const count = ++this.actCount;
    this.hero.stop();
    this.busy = true;
    this.standAtRest();
    this.hero.act = act;
    this.stage.stir(ms);
    if (!(await this.stage.timers.wait(ms)) || count !== this.actCount) return;
    this.busy = false;
    this.settle();
  }

  // ---- going somewhere ------------------------------------------------------------------

  /** A finger is on the telephone box: the student is on the way before it lifts. */
  async approachBooth(): Promise<void> {
    if (this.stage.still || !(await this.walkTo("check", TO_BOOTH))) return;
    this.doorSince = this.stage.now;
    const count = this.actCount;
    // the finger may slide away without a word
    if ((await this.stage.timers.wait(1500)) && count === this.actCount) await this.goHome();
  }

  /** The finger slid away: back again. */
  leaveBooth(): void {
    if (!this.stage.still) void this.goHome();
  }

  /** The check is open in front of the street. When it is gone, the student comes out. */
  async stayInBooth(): Promise<void> {
    if (this.stage.still) return;
    this.busy = true;
    const count = ++this.actCount;
    const waited = (await this.stage.timers.wait(1500)) && (await this.stage.whenSeen());
    if (waited && count === this.actCount) await this.goHome();
  }

  /** Walks to a thing in the street; true on arrival. */
  async walkTo(name: PlaceName, pace: Walk = TO_THING): Promise<boolean> {
    if (!this.plan) return false;
    const { places, walk } = this.plan.street;
    const place = places[name];
    this.actCount++;
    this.busy = true;
    this.doorSince = null;
    let there: boolean;
    if (place.floor === undefined) there = await this.hero.walk(place.heroX, pace);
    else {
      const landed = await this.hero.hop(place.heroX + 4, -20, HOP_UP_MS, 10);
      there = landed && (await this.hero.hop(place.heroX, place.floor - walk + 1, HOP_UP_MS, 9));
    }
    if (there) this.hero.act = "back";
    return there;
  }

  /** Walks to a thing that opens in front of the street, and comes back when it is closed. */
  async visit(name: PlaceName): Promise<void> {
    if (this.stage.still || !(await this.walkTo(name))) return;
    const count = this.actCount;
    const waited = (await this.stage.timers.wait(1500)) && (await this.stage.whenSeen());
    if (!waited || count !== this.actCount) return;
    await this.goHome();
  }

  /** From another screen: the student steps out of the thing that leads there. */
  async comeFrom(name: PlaceName): Promise<void> {
    if (!this.plan || this.stage.still || this.busy || this.isFirst) return;
    const { places, walk } = this.plan.street;
    const { heroX, floor } = places[name];
    const count = ++this.actCount;
    this.hero.stop();
    this.busy = true;
    this.hero.act = "front";
    this.hero.x = heroX;
    this.hero.y = floor === undefined ? 0 : floor - walk + 1;
    if (!(await this.stage.timers.wait(IRIS_MS.open)) || count !== this.actCount) return;
    if (floor !== undefined && !(await this.hero.hop(heroX + 6, 0, 260, 6))) return;
    await this.goHome();
  }

  private async goHome(): Promise<void> {
    this.doorSince = null;
    if (!this.plan || !(await this.hero.walk(this.plan.street.rest, FROM_THING))) return;
    this.busy = false;
    this.settle();
  }

  /** The middle of the telephone box, in dots of the screen. */
  get boothSpot(): Point | null {
    if (!this.plan) return null;
    const { street, top } = this.plan;
    const { x, foot, height } = street.booth;
    return { x: x - street.camera + 15, y: top + foot - height / 2 };
  }

  /** Where the student's middle is, in dots of the screen. */
  get spot(): Point | null {
    if (!this.plan) return null;
    const { street, top } = this.plan;
    return { x: this.hero.x - street.camera + 9, y: top + street.walk + this.hero.y - 15 };
  }

  private standAtRest(): void {
    this.doorSince = null;
    if (!this.plan) return;
    this.hero.x = this.plan.street.rest;
    this.hero.y = 0;
    this.hero.flip = false;
  }

  private settle(): void {
    if (this.busy) return;
    this.standAtRest();
    this.hero.act = RESTING[this.facts?.energy ?? "brisk"];
  }

  // ---- when nothing happens ---------------------------------------------------------------

  /** Small idle things; called before each picture with the idle time so far. */
  tick(time: number, night: number): void {
    const { plan, stage, hero } = this;
    if (stage.still || !plan) return;
    const { particles, random } = stage;
    if (time > this.smokesAt) {
      this.smokesAt = time + STEAM_AFTER_MS + random() * STEAM_UNEVEN_MS;
      const [x, y] = plan.wide ? [316, 72] : [plan.street.rest + 24, 22];
      const isRoof = plan.wide && random() < 0.5;
      if (isRoof) particles.addPuff(118 + plan.street.camera, 55, random);
      else particles.addPuff(x, y, random);
    }
    if (hero.act === "sit" && night > 0.5 && time - this.breathedAt > 2600) {
      this.breathedAt = time;
      particles.addPuff(hero.x + 9, plan.street.walk - 27, random);
    }
    const begins = this.life.update(time, this.possible(plan, night));
    if (begins === "stroll") void this.stroll(plan);
    if (begins === "ball") this.livelyBall = Math.floor(random() * this.fill.rice);
  }

  /** What may happen now: nothing while the box is closed or the student is on the way. */
  private possible({ wide }: HomePlan, night: number): Happening[] {
    if (this.busy || this.lid > 0) return [];
    const list: Happening[] = ["neighbour"];
    if (night <= 0.6) list.push("birds");
    if (this.fill.rice > 0) list.push("ball");
    if (wide || this.isEmpty) list.push("cat");
    if (this.hero.act === "front") list.push("stroll");
    return list;
  }

  private async stroll({ wide, street }: HomePlan): Promise<void> {
    const count = ++this.actCount;
    const alone = () => count === this.actCount && !this.busy;
    if (!(await this.hero.walk(street.rest + (wide ? -44 : 40), STROLL)) || !alone()) return;
    this.hero.act = "back";
    if (!(await this.stage.timers.wait(LOOK_AROUND_MS)) || !alone()) return;
    if ((await this.hero.walk(street.rest, STROLL)) && alone()) this.settle();
  }
}
