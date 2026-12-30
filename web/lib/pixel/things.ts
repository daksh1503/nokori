/** The Big Futon in all its moods, and letters cut by hand from thick strokes. */
import { type Ink, Pic, ditherStep, once, outline, spr } from "./px";
import { SPRITE_KEY } from "./sprites";

// ---- the Big Futon --------------------------------------------------------------

type Eyes = "low" | "shut" | "wide";
/** How far a dot lies from the middle of the quilt: up to 1 is inside. */
type Edge = (x: number, y: number) => number;

/** Edge of a puffy quilt, W × H dots, that sits on the road. */
function quiltEdge(W: number, H: number): Edge {
  return (x, y) => {
    const u = (x - W / 2 - 2) / (W / 2);
    const v = (y - H * 0.5 - 1) / (H * 0.5);
    const puff = 1 - 0.035 * (1 + Math.cos(Math.atan2(v, u) * 9 + 0.5));
    return (Math.abs(u) ** 2.7 + Math.abs(v) ** (v > 0 ? 5 : 2.5)) / puff ** 5;
  };
}

/** The futon as a person: feet, stitched quilt, printed flowers, sheet, sleepy face. */
function futon(W: number, H: number, eyes: Eyes = "low", mouthOpen = false): Pic {
  const p = new Pic(W + 4, H + 8);
  const edge = quiltEdge(W, H);
  futonFeet(p, W, H);
  futonQuilt(p, W, H, edge);
  futonFlowers(p, W, H, edge);
  futonSheet(p, W, H, edge);
  futonFace(p, W, H, eyes, mouthOpen);
  return outline(p, "ink0");
}

function futonFeet(p: Pic, W: number, H: number): void {
  const cx = W / 2 + 2;
  for (const s of [-1, 1])
    for (let y = 0; y < 7; y++)
      for (let x = -7; x <= 7; x++)
        if ((x / 7) ** 2 + ((y - 1) / 6) ** 2 <= 1)
          p.dot(cx + s * W * 0.2 + x, H - 1 + y, y > 3 ? "cloth2" : x < -2 ? "cloth0" : "cloth1");
}

/** Stitched into squares: every square is its own small pillow. */
function futonQuilt(p: Pic, W: number, H: number, edge: Edge): void {
  const cx = W / 2 + 2;
  for (let y = 0; y < H + 2; y++) {
    for (let x = 0; x < W + 4; x++) {
      if (edge(x, y) > 1) continue;
      const u = (x - cx) / (W / 2);
      const v = (y - H * 0.5) / (H * 0.5);
      const gx = ((x - cx) / (W / 4.0) + 40.5) % 1;
      const gy = ((y - H * 0.08) / (H / 3.1) + 40) % 1;
      const seam = Math.min(gx, 1 - gx, gy, 1 - gy) < 0.045;
      let l = 1.35 + u * 1.0 + v * 1.25 + (gx - 0.4) * 0.55 + (gy - 0.4) * 0.75 + (seam ? 0.8 : 0);
      if (edge(x + 3, y + 3) > 1) l += 0.8;
      l = Math.max(0, Math.min(3.99, l));
      p.dot(x, y, "fut" + Math.min(4, ditherStep(l, x, y)));
    }
  }
}

/** Printed flowers, big and a little faded; none hangs over the edge. */
function futonFlowers(p: Pic, W: number, H: number, edge: Edge): void {
  const flower = spr(".zz.zz.\nzZzzzZz\nzzztzzz\n.ztjtz.\nzzztzzz\nzZzzzZz\n.zz.zz.", {
    ...SPRITE_KEY,
    z: "nav0",
    Z: "nav1",
  });
  const places = [
    [0.13, 0.6],
    [0.36, 0.76],
    [0.64, 0.8],
    [0.86, 0.56],
    [0.16, 0.18],
    [0.82, 0.16],
  ];
  for (const [a, b] of places) {
    const x = Math.round(W * a);
    const y = Math.round(H * b);
    if (edge(x + 1, y + 3) < 0.95 && edge(x + 7, y + 3) < 0.95) p.put(flower, x, y);
  }
}

/** A white sheet turned over the top edge. */
function futonSheet(p: Pic, W: number, H: number, edge: Edge): void {
  for (let x = 0; x < W + 4; x++) {
    let top = 0;
    while (top < H && edge(x, top) > 1) top++;
    if (top > H * 0.5) continue;
    const depth = Math.round(H * 0.13 + Math.sin(x / 7) * 1.1);
    const inShade = (x - W / 2 - 2) / (W / 2) > 0.45;
    for (let k = 0; k < depth; k++) {
      const shade = k < 1 ? 0 : k > depth - 2 ? 2 : inShade ? 1 : 0;
      p.dot(x, top + k, "cloth" + shade);
    }
  }
}

function futonFace(p: Pic, W: number, H: number, eyes: Eyes, mouthOpen: boolean): void {
  const cx = W / 2 + 2;
  const fy = Math.round(H * 0.36);
  for (const side of [-1, 1]) {
    const x = Math.round(cx + side * Math.round(W * 0.16)) - 5;
    futonEye(p, x, fy, side, eyes);
    const cheek = x + (side < 0 ? -3 : 9);
    p.rect(cheek, fy + 12, 6, 3, "fut3").dither(cheek, fy + 12, 6, 3, "pink1", 0.5);
  }
  const y = fy + 13;
  if (mouthOpen) p.rect(cx - 3, y, 6, 5, "ink0").rect(cx - 2, y + 3, 4, 1, "pink1");
  else
    p.rect(cx - 3, y + 1, 2, 1, "ink0")
      .rect(cx - 1, y + 2, 3, 1, "ink0")
      .rect(cx + 2, y + 1, 2, 1, "ink0");
}

function futonEye(p: Pic, x: number, y: number, side: number, eyes: Eyes): void {
  if (eyes === "shut") {
    p.rect(x, y + 4, 11, 1, "ink0").rect(x + 1, y + 5, 9, 1, "ink0");
    p.rect(x + (side < 0 ? -1 : 11), y + 3, 1, 1, "ink0");
    return;
  }
  const wide = eyes === "wide";
  p.rect(x + 1, y, 9, 10, "cloth0").rect(x, y + 1, 11, 8, "cloth0");
  p.rect(x + 4, y + (wide ? 3 : 5), 4, wide ? 5 : 4, "ink0").dot(
    x + 5,
    y + (wide ? 4 : 6),
    "cloth0",
  );
  if (wide) p.rect(x + 1, y - 1, 9, 1, "ink0");
  else
    p.rect(x, y, 11, 5, "fut2")
      .rect(x + 1, y - 1, 9, 2, "fut1")
      .rect(x, y + 5, 11, 1, "ink0");
  p.rect(x + 1, y + 10, 9, 1, "fut3");
}

/** The futon standing (three pictures: up, breathing out, eyes shut), falling, landing, napping. */
export const futonSprites = /* @__PURE__ */ once(() => ({
  stand: [futon(92, 60), futon(93, 59), futon(92, 60, "shut")],
  fall: futon(82, 66, "wide", true),
  land: futon(106, 46, "shut", true),
  nap: outline(
    spr(
      `
.....wwwwwwwwwww.....
...wwwwwwwwwwwwwww...
..wwwwaaaaaaaaaWwwV..
.waaaaabaabaabaabbbV.
.aaaaaaaaaaaaaaabbbc.
aaaaoaaoaaaoaaoaabbcc
aabaaooaaaaaooaaabbcc
aabbaaaaoooaaaaabbbcc
aaabppaaaaaaappbbbccc
.aabbbbabbabbabbbccc.
.bbbbbbbbbbbbbbccccd.
..cccccccccccccccdd..
...ww...........ww...`,
      { ...SPRITE_KEY, a: "fut1", b: "fut2", c: "fut3", d: "fut4" },
    ),
    "ink0",
  ),
}));

/** The futon's face while it sleeps on a road, and breathing out. */
export const futonFaces = /* @__PURE__ */ once(() =>
  [
    `
.aaaaaaaaaa.
aaaaaaaaaabb
aaoaaaaaoabb
aaaooaooaabb
appaaaaappbc
abaaaooaabbc
.bbbbbbbbcc.`,
    `
.aaaaaaaaaa.
aaaaaaaaaabb
aaoaaaaaoabb
aaaooaooaabb
appaaoaappbc
abaaoooabbbc
.bbbbbbbbcc.`,
  ].map((s) => outline(spr(s, { a: "fut0", b: "fut1", c: "fut2", o: "ink0", p: "pink1" }), "ink0")),
);

/** The whole futon asleep in the street is this wide and high; rolled up it is shorter. */
export const LYING_FUTON = { width: 40, height: 17 };

/** The futon of the calendar's road, lying flat with its head on the left. breath: 0 or 1. */
export function lyingFuton(width: number, breath: 0 | 1 = 0): Pic {
  const inner = width - 2;
  const p = new Pic(inner, LYING_FUTON.height - 2);
  const middle = 7.5;
  const halfAt = (x: number) => {
    const end = Math.min(x, inner - 1 - x);
    return end < 6 ? 6.5 * Math.sqrt(1 - (1 - end / 6) ** 2) : 6.5;
  };
  for (let x = 0; x < inner; x++) {
    const half = halfAt(x);
    const puff = 0.6 * Math.sin((x / 11) * Math.PI * 2) + (x > 12 ? breath * 0.7 : 0);
    const top = Math.round(middle - half - puff);
    const bottom = Math.round(middle + half);
    for (let y = Math.max(0, top); y <= Math.min(p.h - 1, bottom); y++) {
      const seam = x % 11 === 0 || y === 8;
      const light =
        1.4 + (y < top + 3 ? -0.85 : 0) + (y > bottom - 3 ? 1.1 : 0) + (seam ? 0.75 : 0);
      const shade = Math.max(0, Math.min(3.95, light));
      const ink = x < 11 ? "cloth" + Math.min(2, shade | 0) : "fut" + ditherStep(shade, x, y);
      p.dot(x, y, x === 11 || x === 12 ? "cloth0" : ink);
    }
  }
  const flower = spr(".a.a.\naAaAa\n.ana.\naAaAa\n.a.a.", { a: "nav0", A: "nav1", n: "must0" });
  for (const [x, y] of [
    [17, 3],
    [28, 8],
  ])
    if (x + 8 < inner) p.put(flower, x, y);
  const lying = outline(p, "ink0");
  return width < 20 ? lying : lying.put(futonFaces()[breath], 0, 4);
}

/** The futon folded in three, as it lies in the student's room by day. */
export const foldedFuton = /* @__PURE__ */ once(() => {
  const p = new Pic(46, 30);
  for (let k = 0; k < 3; k++) futonFold(p, 20 - k * 9, k === 2);
  p.rect(13, 15, 7, 1, "ink0").rect(26, 15, 7, 1, "ink0").rect(22, 18, 3, 1, "ink0");
  p.rect(10, 17, 4, 2, "fut3").rect(32, 17, 4, 2, "fut3");
  return outline(p, "ink0");
});

function futonFold(p: Pic, y: number, sheetOnTop: boolean): void {
  for (let b = 0; b < 10; b++) {
    for (let a = 0; a < 46; a++) {
      const edge = Math.abs((a - 22.5) / 23) ** 6 + Math.abs((b - 4.5) / 5) ** 3;
      if (edge > 1) continue;
      const l = Math.max(0, Math.min(3.9, b / 3.4 + (a / 46) * 1.1 + (b > 8 ? 1 : 0)));
      const sheet = sheetOnTop && b < 3;
      p.dot(
        a,
        y + b,
        sheet ? "cloth" + Math.min(2, l | 0) : "fut" + Math.min(4, ditherStep(l, a, b)),
      );
    }
  }
}

// ---- letters ----------------------------------------------------------------------

type Stroke = (x: number, y: number) => boolean;

const inEllipse = (a: number, b: number, rx: number, ry: number) =>
  (a / rx) ** 2 + (b / ry) ** 2 <= 1;
const LETTER_HEIGHT = 26;
/** Width of an upright stroke. */
const st = 7;

/** Each letter: its width, and whether a dot belongs to it. */
const CUT_LETTERS: Readonly<Record<string, readonly [number, Stroke]>> = {
  r: [
    13,
    (x, y) =>
      (x < st && y > 7) ||
      (y > 7 && y < 14 && inEllipse(x - 10, y - 15, 9, 8) && !inEllipse(x - 11, y - 17, 4.5, 4)),
  ],
  R: [
    20,
    (x, y) =>
      x < st ||
      (y < 16 && inEllipse(x - 9, y - 7.5, 10.6, 7.9) && !inEllipse(x - 9, y - 7.5, 3.6, 2.2)) ||
      (y >= 13 && Math.abs(x - 8 - (y - 13) * 0.62) < 4.2),
  ],
  i: [7, (x, y) => x < 7 && (y > 7 || (y < 6 && inEllipse(x - 3, y - 2.6, 3.8, 3.2)))],
  k: [
    18,
    (x, y) =>
      x < st ||
      (y > 7 && y <= 17 && Math.abs(x - 7 - (17 - y) * 0.85) < 3.9) ||
      (y > 15 && Math.abs(x - 7 - (y - 15) * 0.85) < 3.9),
  ],
  y: [
    19,
    (x, y) =>
      (y > 7 &&
        y < 19 &&
        (Math.abs(x - 3 - (y - 8) * 0.5) < 3.7 || Math.abs(x - 15 + (y - 8) * 0.5) < 3.7)) ||
      (y >= 17 && y < 26 && Math.abs(x - 10 + (y - 17) * 0.55) < 3.6),
  ],
  N: [21, (x, y) => x < st || x >= 21 - st || Math.abs(x - 3 - (y / 25) * 15) < 4.4],
  o: [19, (x, y) => inEllipse(x - 9, y - 16.5, 9.6, 9.6) && !inEllipse(x - 9, y - 16.5, 3, 4.2)],
  Y: [
    21,
    (x, y) =>
      (y >= 12 && Math.abs(x - 10) < 4) ||
      (y < 15 && (Math.abs(x - 3 - y * 0.56) < 4 || Math.abs(x - 17 + y * 0.56) < 4)),
  ],
  e: [
    19,
    (x, y) =>
      inEllipse(x - 9, y - 16.5, 9.6, 9.6) &&
      !(inEllipse(x - 9, y - 16.5, 4, 4.8) && Math.abs(y - 17) > 1.6) &&
      !(x > 9 && y > 18 && y < 21),
  ],
  s: [
    16,
    (x, y) => {
      const a =
          inEllipse(x - 7.5, y - 12, 8.2, 5.6) &&
          !inEllipse(x - 7.5, y - 12.3, 3.4, 1.6) &&
          !(x > 8 && y > 12.2 && y < 15),
        b =
          inEllipse(x - 7.5, y - 20.5, 8.2, 5.6) &&
          !inEllipse(x - 7.5, y - 20.2, 3.4, 1.6) &&
          !(x < 7 && y < 20.3 && y > 17);
      return (a && y < 17 && !(x > 7 && y > 13)) || (b && y > 15 && !(x < 7 && y < 20));
    },
  ],
  "!": [
    7,
    (x, y) =>
      (y < 17 && x >= (y > 10 ? 1 : 0) && x < (y > 10 ? 6 : 7)) ||
      (y > 19 && inEllipse(x - 3, y - 22.8, 3.6, 3.3)),
  ],
};

/** Four shades for cutLetters, from the lit edge to the dark one. */
export type LetterShades = readonly [Ink, Ink, Ink, Ink];
export const LETTER_SHADES = {
  risky: ["must0", "must1", "must2", "must3"],
  no: ["fut0", "fut1", "red0", "red2"],
  yes: ["sgn0", "pay0", "pay1", "pay3"],
  wood: ["ceder0", "ceder1", "ceder2", "ceder3"],
} as const satisfies Record<string, LetterShades>;

/**
 * A word in big hand-cut letters with a shadow and a light rim. Only the
 * letters R N Y e i k o r s y and "!" exist; any other word gives null, and the
 * caller sets it in the town face instead.
 */
export function cutLetters(word: string, shades: LetterShades): Pic | null {
  const letters = [...word].map((ch) => CUT_LETTERS[ch]);
  if (!letters.length || letters.some((letter) => !letter)) return null;
  const p = new Pic(
    letters.reduce((sum, [w]) => sum + w + 3, 0),
    LETTER_HEIGHT,
  );
  let x = 0;
  for (const [w, stroke] of letters) {
    paintLetter(p, x, w, stroke, shades);
    x += w + 3;
  }
  return raised(outline(p, "ink0"));
}

function paintLetter(p: Pic, ox: number, w: number, stroke: Stroke, shades: LetterShades): void {
  for (let y = 0; y < LETTER_HEIGHT; y++) {
    for (let x = 0; x < w; x++) {
      if (!stroke(x, y)) continue;
      const lit = !stroke(x, y - 1) || y === 0 || !stroke(x - 1, y) || x === 0;
      const dark = !stroke(x, y + 1) || y === LETTER_HEIGHT - 1;
      const t = Math.max(0, Math.min(1, (y / LETTER_HEIGHT - 0.45) / 0.35));
      p.dot(ox + x, y, shades[lit ? 0 : dark ? 3 : Math.min(2, ditherStep(1 + t, x, y))]);
    }
  }
}

/** Three dots of shadow below and a light rim all round. */
function raised(letters: Pic): Pic {
  const shadow = new Pic(letters.w, letters.h);
  letters.i.forEach((n, k) => {
    if (n) shadow.dot(k % letters.w, (k / letters.w) | 0, "ink0");
  });
  const p = new Pic(letters.w + 1, letters.h + 3);
  p.put(shadow, 0, 1).put(shadow, 0, 2).put(shadow, 0, 3).put(letters, 0, 0);
  return outline(p, "cloth0");
}

/** The name of the app, cut in cedar. */
export const logoPic = /* @__PURE__ */ once(
  () => cutLetters("Nokori", LETTER_SHADES.wood) ?? new Pic(1, 1),
);

/** The question mark over the student's head when a time needs checking. */
export const questionMark = /* @__PURE__ */ once(() =>
  outline(spr(".yyy.\nyy.yy\n...yy\n..yy.\n..yy.\n.....\n..yy.", { y: "must0" }), "ink0"),
);
