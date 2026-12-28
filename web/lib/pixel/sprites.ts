/** Small hand-placed sprites: the cat, the sparrow, steam and other little things. */
import { BAYER, Pic, once, outline, spr } from "./px";

/** The letters used in the sprite texts of people, animals and most things. */
export const SPRITE_KEY = {
  o: "ink0",
  O: "ink1",
  k: "hair1",
  K: "hair0",
  s: "skin0",
  d: "skin1",
  D: "skin2",
  e: "ink0",
  w: "cloth0",
  W: "cloth1",
  V: "cloth2",
  j: "must1",
  L: "must0",
  J: "must2",
  Q: "must3",
  f: "cor0",
  F: "cor2",
  b: "nav1",
  B: "nav2",
  n: "wood3",
  N: "wood5",
  g: "grn2",
  G: "grn3",
  p: "pink0",
  P: "pink1",
  m: "met1",
  M: "met3",
  r: "red1",
  R: "red2",
  c: "cat2",
  C: "cat3",
  t: "cat0",
  T: "cat1",
};

const drawn = (text: string) => outline(spr(text, SPRITE_KEY), "ink0");

/** The cat, sitting (tail up, tail down) and lying (eyes open, breathing). */
export const catSprites = /* @__PURE__ */ once(() => ({
  sit: [
    `
.c...c......
.cc.cc......
.ccccct.....
.cecett.....
.tctctt.....
..tttttt....
..ttttccc...
..tttcccct..
..tttccctt.c
..tttttttt.c
.tttttttttcc
.tt.tttttcc.`,
    `
.c...c......
.cc.cc......
.ccccct.....
.cecett.....
.tctctt.....
..tttttt....
..ttttccc...
..tttcccct..
..tttccctt..
..tttttttt..
.ttttttttt..
.tt.ttttcccc`,
  ].map(drawn),
  loaf: [
    `
.c...c.........
.cc.cccccc.....
.cccccccctttt..
.cOcOtcctttctt.
.ttPttttttcccc.
.ttttttttttcccc
..ttttttttttccc`,
    `
...............
.c...cccccc....
.cc.cccccctttt.
.ccccctcctttcc.
.cOcOtttttcccc.
.ttPttttttttccc
..tttttttttcccc`,
  ].map(drawn),
}));

/** The cat looking into the empty lunch box: eyes open, eyes shut. */
export const catPeeking = /* @__PURE__ */ once(() =>
  [
    `
.c.....c..
.cc...cc..
.cccccctt.
cccccccttt
ceccccettt
cecPPcettt
.cccccttt.
dc......td`,
    `
.c.....c..
.cc...cc..
.cccccctt.
cccccccttt
cOOccOOttt
cccPPccttt
.cccccttt.
dc......td`,
  ].map((s) => outline(spr(s, { ...SPRITE_KEY, d: "cat0" }), "ink0")),
);

/** The moth round a lamp, wings up and down. */
export const mothSprites = /* @__PURE__ */ once(() => [
  spr("w.w\n.V.", SPRITE_KEY),
  spr("...\nwVw", SPRITE_KEY),
]);

/** A sparrow, looking up and picking. */
export const sparrowSprites = /* @__PURE__ */ once(() =>
  [
    `
.nnn..
neNnn.
.wnnnn
..ww..`,
    `
......
.nnnn.
newnnn
.www..`,
  ].map(drawn),
);

/** Two trees with leaves and a bare one. */
export const treeSprites = /* @__PURE__ */ once(() =>
  [
    `
...lll...
.llgglg..
.lggGggG.
lggGgggGG
lgGgggGGG
.gggGGGG.
..GGGGG..
....n....
....n....`,
    `
....l....
...lgG...
..lggG...
..lgGGG..
.lggGGG..
.lgGgGGG.
lggGGGGGG
....n....
....n....`,
    `
..n...n..
.cn.n.nc.
..nn.nn..
.c.nnn.c.
...cn....
....n.c..
....n....
....n....`,
  ].map((s) => outline(spr(s, { ...SPRITE_KEY, l: "grn1" }), "ink0")),
);

/** The letters over a sleeper's head: large and small. */
export const sleepLetters = /* @__PURE__ */ once(() =>
  ["zzzz\n..z.\n.z..\nzzzz", "zzz\n.z.\nzzz"].map((s) => spr(s, { z: "cloth0" })),
);

/** Steam and dust: four sizes, each in three densities. Use as puffs[size][density]. */
export const puffSprites = /* @__PURE__ */ once(() =>
  [2, 3, 4, 5].map((radius) => [1.4, 0.95, 0.5].map((density) => puff(radius, density))),
);

function puff(r: number, density: number): Pic {
  const p = new Pic(r * 2 + 1, r * 2 + 1);
  for (let y = 0; y <= 2 * r; y++) {
    for (let x = 0; x <= 2 * r; x++) {
      const far = Math.hypot(x - r, y - r);
      const thick = density * (1.25 - far / r / 2) > BAYER[(y & 3) * 4 + (x & 3)];
      if (far <= r + 0.2 && thick) p.dot(x, y, "cloth0");
    }
  }
  return p;
}
