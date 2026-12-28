/**
 * The lunch box: one rice ball for each hour the student can still work. To the
 * right of the green leaf lie the wrapped ones with a pickled plum, the safety
 * buffer. The box is told how many to show; it never works out hours.
 */
import type { BentoFill, BentoPlaces } from "./model";
import {
  type Light,
  Pic,
  type Placed,
  ditherStep,
  once,
  outline,
  seeded,
  spr,
  stampAll,
} from "./px";

const RICE_KEY = {
  w: "gohan0",
  W: "gohan1",
  v: "gohan2",
  V: "gohan3",
  X: "gohan4",
  n: "rice3",
  N: "nav0",
  m: "nav2",
  r: "red1",
  R: "red0",
  u: "red2",
  p: "pink0",
  P: "pink1",
  l: "leaf0",
  L: "leaf1",
  M: "leaf2",
  G: "grn3",
  e: "ink1",
  o: "ink0",
};
const rice = (text: string) => outline(spr(text, RICE_KEY), "ink0");

/** Rice balls: plain, sesame and pink ones, half of one, a wrapped one, half of that. */
export const riceSprites = /* @__PURE__ */ once(() => ({
  balls: [
    `
....ww.....
...wwwwv...
...wwwwWv..
..wwwwwWv..
..wwwwwwWv.
.wwwwwwwWv.
.wwNnnnmWvv
wwwnnnnnWWv
wWwnnnnnWvV
.vWnnnnnvV.`,
    `
....ww.....
...wwwwv...
...wewwWv..
..wwwwwWv..
..wwwewwWv.
.wwewwwwWv.
.wwwwwewWvv
wwwewwwwWWv
wWwwwwewWvV
.vWWWWWvvV.`,
    `
....pp.....
...pPPpv...
...wppwWv..
..wwwwwWv..
..wwwwwwWv.
.wwwwwwwWv.
.wwNnnnmWvv
wwwnnnnnWWv
wWwnnnnnWvV
.vWnnnnnvV.`,
  ].map(rice),
  half: rice(`
...........
...........
.w.........
.ww..w...v.
.wwwwPww.v.
.wwwPPPwWv.
.wwNnnnmWvv
wwwnnnnnWWv
wWwnnnnnWvV
.vWnnnnnvV.`),
  wrapped: rice(`
....rR.....
...rRrru...
..wruruvW..
..wwuuwWv..
.LwwwwwWvM.
.lLwwwwWMM.
llLLwwWMMMG
lLlLLLMMLMG
LLLlLMMLMMG
.LLLLMMMMG.`),
  wrappedHalf: rice(`
...........
...........
...........
.w..rr.....
.ww.uruw...
.LwwuuwWvM.
llLwwwwWMMG
lLlLLLMMLMG
LLLlLMMLMMG
.LLLLMMMMG.`),
}));

/** The same in small, for a week with many hours. */
const smallRice = /* @__PURE__ */ once(() => ({
  balls: [rice("..ww..\n.wwwv.\n.wwwW.\nwwnnWv\nwwnnWv\n.WnnV.")],
  half: rice("......\n......\n.w.wv.\nwwPPWv\nwwnnWv\n.WnnV."),
  wrapped: rice("..rR..\n.wruv.\n.wwwW.\nlLwWMG\nLlLMMG\n.LLMM."),
  wrappedHalf: rice("......\n......\n..ru..\nlLwWMG\nLlLMMG\n.LLMM."),
}));

/** The little soy sauce fish that fills a free corner. */
const sauceFish = /* @__PURE__ */ once(() =>
  outline(
    spr("..rr..\n..rr..\n.uooo.\n.uoXo.\n.uuoo.\n.uuuo.\n..uo..\n.uooo.", {
      r: "red1",
      o: "ink1",
      u: "met2",
      X: "cloth0",
    }),
    "ink0",
  ),
);

/** The plastic leaf between the rice and the buffer. */
function leafWall(h: number): Pic {
  const p = new Pic(6, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < 6; x++) {
      const cutOut = (x + (y > 1 ? 1 : 0)) % 3 !== 1 && y < (x % 3 === 0 ? 2 : 3);
      if (cutOut) continue;
      const crease = (y + (x > 2 ? 2 : 0)) % 5 === 4 && x > 0 && x < 5;
      p.dot(x, y, crease || x > 3 ? "leaf2" : x < 2 ? "leaf0" : "leaf1");
    }
  }
  return outline(p, "ink0");
}

type Layout = { rows: number; cols: number; bufferCols: number; step: number };

/** Fewest rows (two or more) in which everything fits, for one size of rice ball. */
function layoutFor(places: BentoPlaces, step: number, available: number): Layout {
  for (let rows = 2; rows < 7; rows++) {
    const bufferCols = Math.ceil(places.wrapped / rows);
    const cols = Math.floor((available - 16 - bufferCols * step) / step);
    if (cols * rows >= places.rice) {
      return { rows, bufferCols, cols: Math.max(6, Math.ceil(places.rice / rows)), step };
    }
  }
  return { rows: 7, bufferCols: 1, cols: 12, step };
}

/** Large rice balls if they fit in three rows, then closer together, then small ones. */
function bestLayout(places: BentoPlaces, available: number): Layout {
  for (const step of [12, 11]) {
    const layout = layoutFor(places, step, available);
    if (layout.rows <= 3) return layout;
  }
  return layoutFor(places, 8, available);
}

const FRONT = 12;

export type BentoDrawing = {
  night?: number;
  light?: Light;
  /** Lifts rice ball k by some dots. */
  hop?: (k: number) => number;
  /** Lifts wrapped rice ball k by some dots. */
  hopWrapped?: (k: number) => number;
};

export class Bento {
  /** Size of the whole box, its front wall and shadow included. */
  readonly w: number;
  readonly h: number;
  /** Height of the inside, for the lid. */
  readonly insideHeight: number;
  readonly cols: number;
  readonly rows: number;
  /** Left edge of the leaf. */
  readonly leafX: number;
  /** The empty box. */
  readonly pic: Pic;
  private readonly bufferCols: number;
  private readonly step: number;
  private readonly rowHeight: number;
  private readonly leaf: Pic;

  /** places: how many it can hold. available: how many dots wide it may be. */
  constructor(
    readonly places: BentoPlaces,
    available: number,
  ) {
    const layout = bestLayout(places, available);
    this.rows = layout.rows;
    this.cols = layout.cols;
    this.bufferCols = layout.bufferCols;
    this.step = layout.step;
    this.rowHeight = layout.step === 12 ? 12 : layout.step;
    this.leafX = 4 + this.cols * this.step;
    this.w = this.leafX + 8 + this.bufferCols * this.step + 5;
    this.insideHeight = this.rows * this.rowHeight + 5;
    this.h = this.insideHeight + FRONT + 6;
    this.pic = this.paint();
    this.leaf = leafWall(this.insideHeight - 3);
  }

  /** Where rice ball k lies, counted from the corner of the box. */
  riceAt(k: number): [x: number, y: number] {
    return [4 + (k % this.cols) * this.step, 3 + ((k / this.cols) | 0) * this.rowHeight];
  }

  /** Where wrapped rice ball k lies. */
  wrappedAt(k: number): [x: number, y: number] {
    return [
      this.leafX + 8 + ((k / this.rows) | 0) * this.step,
      3 + (k % this.rows) * this.rowHeight,
    ];
  }

  /** Everything in the box and the box itself, from back to front. */
  things(fill: BentoFill, o: BentoDrawing = {}): Placed[] {
    return [
      { pic: this.pic, x: 0, y: 0 },
      ...this.wrappedThings(fill, o),
      ...this.riceThings(fill, o),
      { pic: this.leaf, x: this.leafX, y: 1 },
    ];
  }

  draw(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    fill: BentoFill,
    o: BentoDrawing = {},
  ): void {
    const things = this.things(fill, o).map((t) => ({
      ...t,
      x: x + t.x,
      y: y + t.y,
      lit: o.light ?? 2,
    }));
    stampAll(g, things, o.night ?? 0);
  }

  private get small(): boolean {
    return this.step === 8;
  }

  private wrappedThings(fill: BentoFill, o: BentoDrawing): Placed[] {
    const sprites = this.small ? smallRice() : riceSprites();
    const things: Placed[] = [];
    const lay = (pic: Pic, k: number) => {
      const [x, y] = this.wrappedAt(k);
      things.push({ pic, x, y: y - (o.hopWrapped?.(k) ?? 0) });
    };
    const whole = Math.min(fill.wrapped, this.places.wrapped);
    for (let k = 0; k < whole; k++) lay(sprites.wrapped, k);
    if (fill.wrappedHalf && whole < this.places.wrapped) lay(sprites.wrappedHalf, whole);
    if (!this.small && this.rows * this.bufferCols > this.places.wrapped) {
      const [x, y] = this.wrappedAt(this.places.wrapped);
      things.push({ pic: sauceFish(), x: x + 2, y: y + 1 });
    }
    return things;
  }

  private riceThings(fill: BentoFill, o: BentoDrawing): Placed[] {
    const sprites = this.small ? smallRice() : riceSprites();
    const things: Placed[] = [];
    const lay = (pic: Pic, k: number) => {
      const [x, y] = this.riceAt(k);
      things.push({ pic, x, y: y - (o.hop?.(k) ?? 0) });
    };
    const whole = Math.min(fill.rice, this.places.rice);
    for (let k = 0; k < whole; k++) lay(sprites.balls[riceKind(k) % sprites.balls.length], k);
    if (whole >= this.places.rice) return things;
    if (fill.half) lay(sprites.half, whole);
    else if (fill.crumbs) {
      const [x, y] = this.riceAt(whole);
      things.push({ pic: grains(), x: x + 3, y: y + this.rowHeight - 4 });
    }
    return things;
  }

  private paint(): Pic {
    const p = new Pic(this.w, this.insideHeight + FRONT + 3);
    paintWalls(p, this.insideHeight);
    paintLacquer(p, this.insideHeight);
    const random = seeded(this.w * 13 + 5);
    paintFront(p, this.insideHeight, random);
    for (let k = 0; k < this.places.rice; k++) this.paintDent(p, this.riceAt(k), random);
    for (let k = 0; k < this.places.wrapped; k++) this.paintDent(p, this.wrappedAt(k), random);
    return p;
  }

  /** An empty place: a shallow dent, sometimes with a few forgotten grains. */
  private paintDent(p: Pic, [x, y]: [number, number], random: () => number): void {
    const s = this.step - 2;
    const low = y + this.rowHeight;
    for (let a = 1; a < s; a++) p.dot(x + a + 1, low - 2, "lac3");
    p.dot(x + 1, low - 3, "lac3").dot(x + s + 1, low - 3, "lac3");
    p.dot(x + 2, low - 4, "lac3").dot(x + s, low - 4, "lac3");
    if (random() >= 0.42) return;
    const grain = x + 3 + ((random() * (s - 3)) | 0);
    p.dot(grain, low - 4, "gohan1");
    if (random() < 0.6) p.dot(grain + 2, low - 5, "gohan2");
  }
}

/** Mostly plain rice balls, now and then a sesame or a pink one: 0, 1 or 2. */
const riceKind = (k: number) => [0, 1, 0, 2, 0, 0, 1][(k * 5) % 7];

const grains = /* @__PURE__ */ once(() => {
  const p = new Pic(7, 2);
  for (let i = 0; i < 4; i++) p.dot(i * 2, 1 - (i % 2), "gohan0");
  return p;
});

/** The outside of the box: bent cedar with round corners. */
function paintWalls(p: Pic, ih: number): void {
  const w = p.w;
  const h = ih + FRONT;
  for (let y = 0; y < h; y++) {
    const corner = y === 0 || y === h - 1 ? 3 : y === 1 || y === h - 2 ? 1 : 0;
    p.rect(corner, y, w - corner * 2, 1, "ink0");
    const inner = corner + 1;
    if (y > 0 && y < h - 1) p.rect(inner, y, w - inner * 2, 1, y < 2 ? "ceder0" : "ceder1");
  }
}

/** The inside: dark lacquer with a soft sheen running across it. */
function paintLacquer(p: Pic, ih: number): void {
  const w = p.w;
  for (let y = 2; y < ih - 1; y++) {
    for (let x = 3; x < w - 3; x++) {
      if ((y === 2 || y === ih - 2) && (x === 3 || x === w - 4)) continue;
      const sheen = Math.abs(((x + y * 1.6) % 74) - 30) < 7 ? 0.45 : 0;
      const shade = 0.75 + (y < 5 ? 0.9 : 0) - sheen - (y / ih) * 0.35;
      p.dot(x, y, "lac" + Math.min(2, ditherStep(Math.max(0, Math.min(2.99, shade)), x, y)));
    }
  }
  p.rect(3, 2, w - 6, 1, "ink0").rect(3, 2, 1, ih - 4, "ink0");
  p.rect(2, 2, 1, ih - 3, "ceder0").rect(w - 3, 2, 1, ih - 3, "ceder2");
  p.rect(3, ih - 1, w - 6, 1, "ceder0");
}

/** The front wall: bent cedar, its grain and the bark stitches. */
function paintFront(p: Pic, ih: number, R: () => number): void {
  const w = p.w;
  const front = FRONT;
  p.rect(2, ih, w - 4, front - 3, "ceder1");
  p.dither(2, ih + 3, w - 4, front - 5, "ceder2", (u, v) => v * 0.5 + (u > 0.8 ? 0.25 : 0));
  for (let k = 0; k < w / 5; k++) {
    const a = 3 + ((R() * (w - 24)) | 0),
      b = ih + 1 + ((R() * (front - 4)) | 0);
    p.rect(a, b, 6 + ((R() * 14) | 0), 1, R() < 0.4 ? "ceder0" : "ceder2");
  }
  p.rect(2, ih + front - 3, w - 4, 1, "ceder3").rect(3, ih + front - 2, w - 6, 1, "ceder4");
  p.rect(1, ih, w - 2, 1, "ceder3");
  p.rect(1, ih + 1, w - 2, 1, "ceder0");
  for (let k = 0; k < 4; k++) p.rect(((w * 0.46) | 0) + (k % 2), ih + 2 + k * 2, 2, 1, "ceder5");
}

// ---- round the box -----------------------------------------------------------------

/** The cloth the box came in, spread on the bench. */
export function clothPic(w: number, h: number): Pic {
  const p = new Pic(w, h);
  for (let y = 0; y < h; y++) {
    const corner = y > h - 4 ? (y - h + 4) * 3 : 0;
    const inset = Math.round(Math.abs(Math.sin(y * 0.55)) * 1.4 + corner);
    for (let x = inset; x < w - inset; x++) p.dot(x, y, clothInk(x, y, y / h));
  }
  return p;
}

function clothInk(x: number, y: number, t: number): string {
  const fold = Math.sin(x * 0.19 + y * 0.12) + Math.sin(x * 0.053 - y * 0.2);
  const shade = Math.max(1, Math.min(3.9, 1.5 + fold * 0.55 + t * 0.8));
  const printed = (x + (((y / 6) | 0) % 2) * 5) % 10 < 2 && y % 6 < 2;
  if (printed) return shade > 2.6 ? "indi0" : "cloth1";
  return "indi" + ditherStep(shade, x, y);
}

/** One of the two knotted ears of the cloth. */
export const clothEar = /* @__PURE__ */ once(() =>
  outline(
    spr(
      `
..aaab....
.aaabbbc..
aaabbbbcc.
aabbcbbccd
abbbbccccd
.bbccbbcdd
..bbbcccd.
...bbccdd.
....ccdd..`,
      { a: "indi1", b: "indi2", c: "indi3", d: "indi4" },
    ),
    "ink0",
  ),
);

/** The wooden lid with a rice ball on its label; as wide as the box, insideHeight + 2 high. */
export function lidPic(w: number, h: number): Pic {
  const p = new Pic(w, h);
  const random = seeded(17);
  for (let y = 0; y < h; y++) {
    const corner = y === 0 || y === h - 1 ? 3 : y === 1 || y === h - 2 ? 1 : 0;
    p.rect(corner, y, w - corner * 2, 1, "ink0");
    const wood = y < 3 ? "ceder0" : y > h - 4 ? "ceder3" : "ceder1";
    if (y > 0 && y < h - 1) p.rect(corner + 1, y, w - corner * 2 - 2, 1, wood);
  }
  for (let k = 0; k < w / 3; k++) {
    const x = 4 + ((random() * (w - 40)) | 0);
    const y = 3 + ((random() * (h - 7)) | 0);
    p.rect(x, y, 10 + ((random() * 22) | 0), 1, random() < 0.5 ? "ceder2" : "ceder0");
  }
  const left = (w / 2 - 14) | 0;
  const top = (h / 2 - 9) | 0;
  p.rect(left, top, 28, 18, "cloth0").box(left, top, 28, 18, "cloth2");
  return p.put(riceSprites().balls[0], (w / 2 - 6) | 0, (h / 2 - 6) | 0);
}
