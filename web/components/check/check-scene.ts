import { riceSprites } from "@/lib/pixel/bento";
import { keeperSprites } from "@/lib/pixel/people";
import { css, once, Pic, seeded, stamp } from "@/lib/pixel/px";
import { counterPic, shutterPic, STALL_GROUND, STALL_WIDTH, stallPic } from "@/lib/pixel/shop";
import { Hero, type Frame, type Grid, type Stage } from "@/lib/pixel/stage";
import { futonSprites, questionMark } from "@/lib/pixel/things";
import { curtainFrames, farTownPic, skyPic } from "@/lib/pixel/town";

/*
 * The shop of "Can I take this shift?". Yes: the shutter rolls up and a rice
 * ball flies over. Risky: the shutter slips, and the keeper holds it half way. No:
 * the Big Futon drops in front of the door. While a question is on its way, the
 * shutter hangs half way and a question mark stands over the student; the futon
 * goes off at once: no old answer is left in the picture. When the shift is added,
 * the student steps up to the counter and gets a rice ball over it.
 * Drawing only; what is asked and answered comes from outside.
 */

/** What the shop shows. */
export type ShopMood = "yes" | "no" | "risky" | "doubt" | "permit" | "asking";

const CURTAIN = "#c2410c";
const OPEN: Record<ShopMood, number> = {
  yes: 1,
  asking: 0.5,
  risky: 0.42,
  no: 0,
  doubt: 0,
  permit: 0,
};
const SHUTTER_MS = 240;
const FALL_MS = 330;
/** Gone before the next answer is there, on all but the fastest networks. */
const LEAVE_MS = 300;
/** Risky: how far the shutter slips, and how long before the keeper has it again. */
const SLIPPED = 0.14;
const SLIP_MS = 150;
/** There the keeper holds it, in front of the shutter and beside the big word on phones. */
const HOLDS_AT = 62;
/** The curtain hangs as soon as the shop is a little open. */
const CURTAIN_FROM = 0.1;
/** Now and then the shutter slips a little more, in dots, one step every 100 ms. */
const SLIPS_AGAIN = [1, 3, 4, 4, 3, 1];
const SLIPS_EVERY_MS = 5700;
/** Everything that an answer sets going is over by then. */
const ANSWER_MS: Partial<Record<ShopMood, number>> = { yes: 1200, no: 1300, risky: 700 };
const THROW_MS = 320;
/** From the top of the shop's picture to the kerb the student stands on. */
export const KERB = STALL_GROUND + 26;

/** Where the shop's own picture ends and the rest of the street begins. */
const ROAD_TOP = 116;
const LANE = 26;

/** Adding a shift: the student comes to the counter; once it is saved, a rice ball is handed over. */
export type Adding = "saving" | "saved";
const STEP_UP_MS = 300;
const HAND_MS = 340;
/** The rice ball is in the student's hands, and seen there for a moment. */
export const HANDED_OVER_MS = 1050;
/** How far from the shop's left corner the student stands at the counter. */
const AT_COUNTER = -10;

type Futon = { pose: "fall" | "land" | "stand" | "leave"; since: number };

/** Where the shop stands, in dots; `scale` 2 is the close camera of wide screens. */
export type ShopPlace = {
  scale: 1 | 2;
  width: number;
  height: number;
  /** Top of the shop's picture. */
  top: number;
  shop: number;
  student: number;
  horizon: number;
};

/** The place for a grid: before the text box on phones, beside it on wide screens. */
export function shopPlace(grid: Grid, box: { left: number; top: number }): ShopPlace {
  if (!grid.wide) {
    const left = ((grid.width - 130) / 2) | 0;
    return {
      scale: 1,
      width: grid.width,
      height: grid.height,
      top: box.top + 3 - KERB,
      shop: left + 38,
      student: left + 9,
      horizon: Math.max(90, Math.min(150, box.top)),
    };
  }
  const width = Math.ceil(grid.width / 2);
  const height = Math.ceil(grid.height / 2);
  const room = box.left / 2;
  const student = Math.max(1, Math.round((room - 125) / 2));
  const shop = student + Math.min(33, Math.max(20, Math.round(room - 92 - student)));
  return { scale: 2, width, height, top: height - 112, shop, student, horizon: 90 };
}

export class ShopScene {
  private readonly hero: Hero;
  private mood: ShopMood | null = null;
  private play = 0;
  private shutter = { from: 0, to: 0, at: -Infinity, ms: SHUTTER_MS };
  private futon: Futon | null = null;
  private keeper: "stand" | "bow" | "throw" | "hold" = "stand";
  private riceSince: number | null = null;
  /** Since when the rice ball goes over the counter; it stays with the student afterwards. */
  private handedSince: number | null = null;
  private adding: Adding | null = null;
  private cheerSince = 0;
  private steamAt = 0;
  private place: ShopPlace | null = null;

  constructor(private readonly stage: Stage) {
    this.hero = new Hero(stage);
  }

  /** Plays the change to a new answer. */
  show(mood: ShopMood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    if (this.stage.still) return;
    this.stage.stir(ANSWER_MS[mood] ?? LEAVE_MS);
    const play = ++this.play;
    void this.perform(mood, async (ms) => (await this.stage.timers.wait(ms)) && play === this.play);
  }

  /** Plays the adding of the shift; null when it was not saved after all. */
  add(adding: Adding | null): void {
    if (adding === this.adding) return;
    this.adding = adding;
    this.handedSince = null;
    if (this.stage.still) return;
    // nothing that an answer has set going runs into it
    const play = ++this.play;
    this.riceSince = null;
    if (this.keeper !== "hold") this.keeper = "stand";
    this.stage.stir(adding === "saved" ? HANDED_OVER_MS : STEP_UP_MS);
    void this.performAdding(
      adding,
      async (ms) => (await this.stage.timers.wait(ms)) && play === this.play,
    );
  }

  private async performAdding(
    adding: Adding | null,
    wait: (ms: number) => Promise<boolean>,
  ): Promise<void> {
    const { hero, place, stage } = this;
    const counter = place ? place.shop - place.student + AT_COUNTER : 0;
    // A quick server has answered before the student is there: first the way, then the rice ball.
    const goal = adding ? counter : 0;
    if (hero.x !== goal && !(await hero.walk(goal, { maxMs: STEP_UP_MS }))) return;
    hero.flip = false;
    hero.act = "front";
    if (adding !== "saved" || !(await wait(0))) return;
    if (this.keeper !== "hold") this.keeper = "bow";
    this.handedSince = stage.now;
    if (!(await wait(HAND_MS))) return;
    // Nobody cheers over a shift that uses the buffer.
    if (this.keeper === "hold") return;
    this.handedSince = null;
    hero.act = "eat";
  }

  /** The finished picture of an answer, without any movement. */
  private settle(mood: ShopMood): void {
    this.mood = mood;
    this.play++;
    this.riceSince = null;
    this.hero.x = 0;
    this.shutter = { from: OPEN[mood], to: OPEN[mood], at: -Infinity, ms: SHUTTER_MS };
    this.futon = mood === "no" ? { pose: "stand", since: -Infinity } : null;
    this.keeper = mood === "asking" ? "stand" : mood === "risky" ? "hold" : "bow";
    this.hero.act = mood === "yes" ? "happy" : mood === "risky" ? "tired" : REST[mood];
    if (this.adding === "saved") this.hero.act = "eat";
  }

  private async perform(mood: ShopMood, wait: (ms: number) => Promise<boolean>): Promise<void> {
    this.riceSince = null;
    if (mood === "no") return this.dropFuton(wait);
    // it is on its way since the question was asked: do not call it back
    if (this.futon && this.futon.pose !== "leave")
      this.futon = { pose: "leave", since: this.stage.now };
    this.keeper = "stand";
    this.hero.act = REST[mood];
    if (mood === "risky") return this.holdShutter(wait);
    this.roll(OPEN[mood]);
    if (mood === "yes") await this.throwRice(wait);
  }

  private roll(to: number, ms = SHUTTER_MS): void {
    this.shutter = { from: this.opened(), to, at: this.stage.now, ms };
  }

  /** It slips nearly shut, and is pushed up again to where one can just get through. */
  private async holdShutter(wait: (ms: number) => Promise<boolean>): Promise<void> {
    this.hero.act = "front";
    this.roll(SLIPPED, SLIP_MS);
    if (!(await wait(SLIP_MS + 70))) return;
    this.keeper = "hold";
    this.hero.act = REST.risky;
    this.roll(OPEN.risky);
  }

  /** How far the shutter is up now, 0 to 1. */
  private opened(): number {
    const { from, to, at, ms } = this.shutter;
    const a = this.stage.progress(at, ms);
    return from + (to - from) * (1 - (1 - a) ** 2);
  }

  private async dropFuton(wait: (ms: number) => Promise<boolean>): Promise<void> {
    const { stage, hero } = this;
    this.roll(0);
    if (this.futon && this.futon.pose !== "leave") {
      // It sits there already: a small bounce says that this is a new answer.
      this.futon = { pose: "land", since: stage.now };
      if (await wait(130)) this.futon = { pose: "stand", since: stage.now };
      return;
    }
    hero.act = "front";
    if (!(await wait(120))) return;
    this.futon = { pose: "fall", since: stage.now };
    if (!(await wait(FALL_MS))) return;
    this.futon = { pose: "land", since: stage.now };
    hero.act = "tumble";
    this.throwDust();
    if (!(await wait(140))) return;
    this.futon = { pose: "stand", since: stage.now };
    if (await wait(480)) hero.act = "sit";
  }

  private async throwRice(wait: (ms: number) => Promise<boolean>): Promise<void> {
    if (!(await wait(230))) return;
    this.keeper = "throw";
    this.riceSince = this.stage.now;
    if (!(await wait(THROW_MS))) return;
    this.riceSince = null;
    this.keeper = "bow";
    this.hero.act = "cheer";
    this.cheerSince = this.stage.now;
    this.throwConfetti();
    if (!(await wait(520))) return;
    this.hero.act = "eat";
    if (!(await wait(1600))) return;
    this.hero.act = "happy";
    this.keeper = "stand";
  }

  private throwDust(): void {
    if (!this.place) return;
    const { random, particles } = this.stage;
    const x = this.place.shop + 42;
    for (let i = 0; i < 16; i++) {
      const side = i < 8 ? -1 : 1;
      particles.add({
        x: x + side * 40,
        y: STALL_GROUND + 24,
        vx: side * (10 + random() * 50),
        vy: -8 - random() * 24,
        gravity: 32,
        life: 0.6 + random() * 0.4,
        look: { color: "con1", size: 3, shrinks: true },
      });
    }
  }

  private throwConfetti(): void {
    if (!this.place) return;
    const { random, particles } = this.stage;
    for (let i = 0; i < 12; i++) {
      particles.add({
        x: this.place.student + 9,
        y: STALL_GROUND - 4,
        vx: (random() - 0.5) * 80,
        vy: -50 - random() * 40,
        gravity: 150,
        life: 0.8,
        look: { color: ["gohan0", "leaf0", "must0"][i % 3]!, size: 2 },
      });
    }
  }

  // ---- drawing -----------------------------------------------------------------------

  draw(frame: Frame, place: ShopPlace, mood: ShopMood): void {
    const { g, still } = frame;
    if (still) this.settle(mood);
    this.place = place;
    g.save();
    g.scale(place.scale, place.scale);
    this.drawBackground(frame, place);
    g.translate(0, place.top);
    this.drawShop(frame, place);
    frame.stage.particles.draw(g, frame.night);
    this.drawFuton(frame, place);
    this.drawStudent(frame, place);
    g.restore();
  }

  /** Dots the shutter hangs lower for a moment: it is held, not fixed. */
  private slip(time: number, still: boolean): number {
    if (still || this.keeper !== "hold") return 0;
    return SLIPS_AGAIN[((time % SLIPS_EVERY_MS) / 100) | 0] ?? 0;
  }

  private drawBackground({ g, stage }: Frame, { width, height, top, horizon }: ShopPlace) {
    const sky = stage.layer(`sky${width}x${height}x${horizon}`, () =>
      skyPic(width, height, horizon),
    );
    g.drawImage(sky, 0, 0);
    const far = stage.layer("far", farTownPic);
    for (let x = -190; x < width; x += far.width) g.drawImage(far, x, top - 32);
    const below = height - top - ROAD_TOP;
    if (below > 0)
      g.drawImage(
        stage.layer(`road${width}x${below}`, () => roadPic(width, below)),
        0,
        top + ROAD_TOP,
      );
  }

  private drawShop({ g, stage, night, lamps, time, still }: Frame, { width, shop }: ShopPlace) {
    g.drawImage(
      stage.layer(`stall${width}x${shop}`, () => stallPic(width, shop)),
      0,
      0,
    );
    const open = this.opened();
    const holds = this.keeper === "hold";
    const drawKeeper = () => {
      const isUp = this.keeper === "bow" && !still && ((time / 520) | 0) % 3 === 2;
      // holding up the shutter is the same as throwing: one arm high over the head
      const pose = this.keeper === "hold" ? "throw" : isUp ? "stand" : this.keeper;
      const keeper = keeperSprites()[pose];
      const x = shop + (holds ? HOLDS_AT : 34);
      if (open > 0) stamp(g, keeper, x, STALL_GROUND - 10 - keeper.h, night, 2);
      stamp(g, counterPic(), shop + 4, STALL_GROUND - 13, night, 2);
    };
    if (!holds) drawKeeper();
    if (open > 0 && !still && time - this.steamAt > 600) {
      this.steamAt = time;
      stage.particles.addPuff(shop + 68, STALL_GROUND - 32, stage.random);
    }
    const shutter = stage.layer("shutter", shutterPic);
    const closed = Math.round((1 - open) * shutter.height);
    const shown = Math.min(shutter.height, closed + this.slip(time, still));
    if (shown > 0)
      g.drawImage(
        shutter,
        0,
        shutter.height - shown,
        shutter.width,
        shown,
        shop + 5,
        23,
        shutter.width,
        shown,
      );
    if (holds) drawKeeper();
    if (open > CURTAIN_FROM) {
      const frames = curtain();
      const blown = this.stage.now - this.shutter.at < 700 ? 90 : 520;
      const step = still ? 0 : ((time / blown) | 0) % frames.length;
      stamp(g, frames[step]!, shop + 7, 18, night, lamps < 1 ? 0 : 2);
    } else {
      g.fillStyle = css("wood3", night, 1);
      g.fillRect(shop + 4, 19, STALL_WIDTH - 8, 3);
    }
  }

  private drawStudent({ g, night, time, still }: Frame, { student, shop }: ShopPlace) {
    const { hero, stage } = this;
    const isLow = hero.act === "sit" || hero.act === "tumble";
    const pose = hero.sprite(time);
    const ground = STALL_GROUND + (isLow ? 27 : 22);
    const x = Math.round(student + hero.x) - (hero.act === "tumble" ? 3 : 0);
    const isUp = hero.act === "cheer" && !still;
    const hop = isUp ? Math.round(Math.abs(Math.sin((stage.now - this.cheerSince) / 110)) * 8) : 0;
    shadow(g, x + 2, ground - 1, 15, night);
    stamp(g, pose, x, ground - pose.h - hop, night, 2, hero.flip);
    if (this.handedSince !== null) this.drawHanded(g, { from: shop + 34, to: x + 4 }, night);
    if (this.riceSince !== null) {
      const a = stage.progress(this.riceSince, THROW_MS);
      const from = shop + 46;
      const y = STALL_GROUND - 30 + 18 * a - Math.sin(a * Math.PI) * 22;
      stamp(g, riceSprites().balls[0]!, from + (x + 3 - from) * a, y, night, 2);
    }
    if (this.mood === "doubt" || this.mood === "asking") {
      const bob = still ? 0 : Math.round(Math.sin(time / 400));
      stamp(g, questionMark(), x + 4, ground - 46 + bob, night, 2);
    }
  }

  /** The rice ball slides over the counter, and drops into the student's hands. */
  private drawHanded(
    g: CanvasRenderingContext2D,
    { from, to }: { from: number; to: number },
    night: number,
  ): void {
    const a = this.stage.progress(this.handedSince!, HAND_MS);
    const ball = riceSprites().balls[0]!;
    const top = STALL_GROUND - 12 - ball.h;
    const drop = Math.max(0, (a - 0.6) / 0.4);
    stamp(g, ball, from + (to - from) * a, top + drop * 12, night, 2);
  }

  private drawFuton({ g, night, time, still }: Frame, { shop, width }: ShopPlace) {
    const futon = this.futon;
    if (!futon) return;
    const sprites = futonSprites();
    const since = this.stage.now - futon.since;
    const centre = shop + 42;
    const ground = STALL_GROUND + 26;
    const put = (pic: Pic, dx = 0, dy = 0) => {
      const w = Math.max(20, pic.w - 10 - Math.abs(dy) * 0.4);
      shadow(g, centre + dx - w / 2, ground - 2, w, night);
      stamp(g, pic, centre + dx - pic.w / 2, ground - pic.h + 3 + dy, night, 2);
    };
    if (futon.pose === "fall") {
      const a = this.stage.progress(futon.since, FALL_MS);
      put(sprites.fall, 0, -(1 - a * a) * (ground + (this.place?.top ?? 0) + 20));
    } else if (futon.pose === "land") put(sprites.land);
    else if (futon.pose === "leave") {
      const a = this.stage.progress(futon.since, LEAVE_MS);
      if (a >= 1) this.futon = null;
      else
        put(
          sprites.stand[0]!,
          // off at once: half way after a third of the time
          a ** 0.8 * (width - centre + 60),
          -Math.abs(Math.sin(a * Math.PI * 2)) * 10,
        );
    } else {
      const breath = time % 5200;
      const pose = still ? 0 : breath > 4500 ? 2 : breath % 2200 > 1300 ? 1 : 0;
      const bounce = still || since >= 260 ? 0 : -([3, 5, 3, 1][(since / 55) | 0] ?? 0);
      put(sprites.stand[pose]!, 0, bounce);
    }
  }
}

const REST = {
  asking: "front",
  yes: "front",
  risky: "tired",
  no: "sit",
  doubt: "front",
  permit: "sit",
} as const;

const curtain = once(() => curtainFrames(CURTAIN));

function shadow(g: CanvasRenderingContext2D, x: number, y: number, w: number, night: number): void {
  g.fillStyle = css("asp3", night, 0);
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), 2);
}

/** The street in front of the shop: the road, and the pavement on this side of it. */
function roadPic(W: number, H: number): Pic {
  const p = new Pic(W, H);
  const random = seeded(12);
  p.rect(0, 0, W, H, "asp1").dither(0, 0, W, LANE * 2, "asp2", 0.4);
  for (let i = 0; i < W; i++)
    p.dot((random() * W) | 0, (random() * LANE * 2) | 0, random() < 0.5 ? "asp0" : "asp3");
  for (let x = 4; x < W; x += 34) p.rect(x, LANE, 18, 3, "cloth2");
  const kerb = LANE * 2;
  p.rect(0, kerb, W, 1, "con4")
    .rect(0, kerb + 1, W, 3, "con3")
    .rect(0, kerb + 4, W, 1, "con0");
  const pavement = kerb + 5;
  p.rect(0, pavement, W, H, "con1").dither(0, pavement, W, H, "con2", 0.1);
  for (let y = pavement, row = 0; y < H; y += 14, row++) {
    p.rect(0, y + 13, W, 1, "con2");
    for (let x = row % 2 ? 0 : 7; x < W; x += 14) p.rect(x, y, 1, 13, "con2");
  }
  return p;
}
