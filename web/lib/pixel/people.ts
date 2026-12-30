/** The student in every pose, the shopkeeper, and the small walker of the town map. */
import { type Pic, type SpriteKey, once, outline, spr, stack } from "./px";
import { SPRITE_KEY } from "./sprites";

const sprite = (text: string) => spr(text, SPRITE_KEY);

// ---- the student from the side, walking to the right --------------------------

const SIDE_HEAD = `
......kk..k.....
....kkKKkkk.....
...kKKKKkkkkk...
..kkKKkkkkkkkk..
.kkkKkkkkkkkkkk.
.kkkkkkkkkkkkkk.
.kkkkkkkkskksks.
.kkkkkddsssssss.
.kkkkdsssesssess
.kkkksdssesssess
..kkksspsssssds.
...kkssspsssdss.
....ddssssssss..
......dddddd....`;
const SIDE_BODY = `
....fffffffff...
...fFffffffff...
.ggfFFFFffjj....
ggGjjFfFjjjLj...
ggGjjFffjjjjLj..
gGGJjjjjjjjjjj..
gGGJJJjjjjjjjj..
.GGJjjjjjjjjJj..
..GJJJJjjjjJJ...
....QJJJJJJJ....`;
/** Straight down, swinging forward, swinging back. */
const ARMS = [
  `
jj.
jjJ
JjJ
.jJ
.dd`,
  `
.jj..
.jjJ.
..jjJ
...dd`,
  `
..jj.
.JjJ.
JjJ..
dd...`,
];
const LEGS = [
  `
..bbbBBB...
..bbb.BBB..
.bbb...BBB.
.bb.....BBn
nnn......nN
NNN........`,
  `
..bbbBBB...
..bbbBBB...
...bbBBB...
..bbb.BBB..
.nnbb.BBnn.
.NNn...NNN.`,
  `
...bbbBB...
...bbbB....
...bbbBB...
...bbb.nn..
...bbb.NN..
...nnnn....`,
  `
..BBBbbb...
..BBB.bbb..
.BBB...bbb.
.BB.....bbn
nnn......nn
NNN........`,
  `
..BBBbbb...
..BBBbbb...
...BBbbb...
..BBB.bbb..
.nnBB.bbnn.
.NNn...NNN.`,
  `
...BBBbb...
...BBBbb...
...BBBbb...
...nn.bbb..
...NN.bbb..
......nnnn.`,
];
const STANDING_LEGS = `
...bbbbBB..
...bbbbBB..
...bbb.BB..
...bbb.BB..
...bbb.BB..
...nnnnNNN.`;

function sidePose(legs: string, arm: number, bob: number, armX = 6, key: SpriteKey = SPRITE_KEY) {
  const parts = [
    [spr(legs, key), 3, 24],
    [spr(SIDE_BODY, key), 1, 14 + bob],
    [spr(SIDE_HEAD, key), 1, bob],
    [spr(ARMS[arm], key), armX, 18 + bob],
  ] as const;
  return outline(stack(18, 31, parts), "ink0");
}

const walkPoses = (key: SpriteKey): Pic[] => [
  sidePose(LEGS[0], 1, 1, 6, key),
  sidePose(LEGS[1], 0, 0, 6, key),
  sidePose(LEGS[2], 2, 0, 6, key),
  sidePose(LEGS[3], 2, 1, 5, key),
  sidePose(LEGS[4], 0, 0, 6, key),
  sidePose(LEGS[5], 1, 0, 6, key),
];

/** A neighbour on the way home: grey hair, a blue coat, a red scarf, a brown bag. */
const NEIGHBOUR_KEY: SpriteKey = {
  ...SPRITE_KEY,
  k: "met1",
  K: "met0",
  j: "enam2",
  J: "enam3",
  L: "enam1",
  Q: "enam3",
  f: "red1",
  F: "red2",
  g: "ceder1",
  G: "ceder3",
  b: "wood4",
  B: "wood5",
};
export const neighbourSprites = /* @__PURE__ */ once(() => walkPoses(NEIGHBOUR_KEY));

// ---- the student from the front: one head shape, several faces and bodies ------

/** upper and lower: two letters for each eye; mouth: two letters. */
const face = (upper: string, lower: string, mouth: string) =>
  sprite(`
.....kk..k......
....kkKkkkk.....
..kkKKKKkkkkk...
.kkKKKkkkkkkkk..
.kkKkkkkkkkkkk..
kkkkkkkkkkkkkkk.
kkkkskkskkskkkk.
kkkssssssssskkk.
kks${upper}ssss${upper}skkk.
kks${lower}ssss${lower}sdkk.
.kspsssssspskk..
..kssss${mouth}ssdk...
...ddsssssdd....`);

const SITTING = `
...ffffffffff...
..ffFffffffFff..
.jjFFffffffFjjj.
jjjjFFFffFFjjjjj
jLjjjjfFjjjjjjjJ
jLjjjjffjjjjjjjJ
jjJjjjfFjjjjJjJJ
jjJJddwwwddJJjJJ
.jjddswrwsddJJJ.
..jJJJwwwJJJJJ..
.bbbbbbbbBBBBBB.
bbbbbbbbbBBBBBBB
bbbbbbbbBBBBBBBB
.bbbb......BBBB.
.bbbb......BBBB.
.nnnn......nnnn.
nnnnn......nnnnn
NNNNN......NNNNN`;
const STANDING = `
...ffffffffff...
..ffFffffffFff..
.jjFFffffffFjjj.
jjjjFFFffFFjjjjj
jLjjjjfFjjjjjjjJ
jLjjjjffjjjjjjJJ
jjJjjjfFjjjjJjJJ
jjJjjjjjjjjjJjJ.
dd.JjjjjjjjJJ.dd
dd.QJJJJJJJQQ.dd
...bbbbbBBBBB...
...bbbb.BBBBB...
...bbbb..BBBB...
...bbbb..BBBB...
...nnnn..nnnn...
..NNNNN..NNNNN..`;
const CHEERING = `
dd............dd
ddj..........jdd
jjj..ffffff..jjj
.jjjffffffffjjj.
.JjjjFFffFFjjjJ.
..JLjjFffFjjjJ..
...jjjjFfjjjJ...
...jjjjjjjjjJ...
...JjjjjjjjJJ...
...QJJJJJJJQQ...
...bbbbbBBBBB...
...bbbb.BBBBB...
...bbbb..BBBB...
...nnnn..nnnn...
..NNNNN..NNNNN..`;
const TUMBLING = `
...ffffffffff...
..ffFffffffFff..
.jjFFffffffFjjj.
djjjFFFffFFjjjjd
ddjjjjfFjjjjjjdd
.dJjjjffjjjjjJd.
...jjjfFjjjjJ...
...JjjjjjjjJJ...
.nnbbbbbBBBBnnn.
nnnbbbb.BBBBnnnn
NNNbb.....BBNNNN`;
const SLUMPED = `
................
...ffffffffff...
..ffFffffffFff..
.jjFFffffffFjjj.
jjjjFFFffFFjjjjj
jLjjjjfFjjjjjjjJ
jjjjjjffjjjjjjJJ
jjJjjjfFjjjjJjJJ
JjJjjjjjjjjjJjJJ
dd.JjjjjjjjJJ.dd
dd.QJJJJJJJQQ.dd
...bbbbbBBBBB...
...bbbb.BBBBB...
...bbbb..BBBB...
...nnnn..nnnn...
..NNNNN..NNNNN..`;
const EATING = `
...ffffffffff...
..ffFffffffFff..
.jjFFffffffFjjj.
jjjjFFFffFFjjjjj
jLjjdwwwwdjjjjjJ
jLjjdwnnwdjjjjJJ
.jjJjjddjjjjJjJ.
..jJjjjjjjjjJJ..
...JjjjjjjjJJ...
...QJJJJJJJQQ...
...bbbbbBBBBB...
...bbbb.BBBBB...
...bbbb..BBBB...
...bbbb..BBBB...
...nnnn..nnnn...
..NNNNN..NNNNN..`;
const WAVING = `
..............dd
...ffffffffff.dd
..ffFffffffFffjj
.jjFFffffffFjjjj
jjjjFFFffFFjjjj.
jLjjjjfFjjjjjJ..
jLjjjjffjjjjJ...
jjJjjjfFjjjjJ...
jjJjjjjjjjjjJ...
dd.JjjjjjjjJJ...
dd.QJJJJJJJQQ...
...bbbbbBBBBB...
...bbbb.BBBBB...
...bbbb..BBBB...
...nnnn..nnnn...
..NNNNN..NNNNN..`;
const BACK_HEAD = `
.....kk..k......
....kkKkkkk.....
..kkKKKKkkkkk...
.kkKKKkkkkkkkk..
.kkKkkkkkkkkkk..
kkkkkkkkkkkkkkk.
kkkkkkkkkkkkkkk.
kkkkkkkkkkkkkkk.
kkkkkkkkkkkkkkk.
kkkkkkkkkkkkkkk.
.kkkkkkkkkkkkk..
..kkkkkkkkkkk...
...ddkkkkkdd....`;
const BACK_BODY = `
...ffffffffff...
..fffFFFFFFfff..
.jjgggggggggjjj.
jjjgGGGGGGGgjjjj
jLjgGggggGGgjjjJ
jLjgGGGGGGGgjjJJ
jjjgGggggGGgJjJJ
jjJgGGGGGGGgJjJ.
dd.gggggggggJ.dd
dd.QJJJJJJJQQ.dd
...bbbbbBBBBB...
...bbbb.BBBBB...
...bbbb..BBBB...
...bbbb..BBBB...
...nnnn..nnnn...
..NNNNN..NNNNN..`;

/** With a rice ball in both hands: "n" is its seaweed. */
const EATING_KEY = { ...SPRITE_KEY, n: "rice3" };

function frontPose(head: Pic, body: string, bob = 0, key: SpriteKey = SPRITE_KEY): Pic {
  const lower = spr(body, key);
  const parts = [
    [lower, 0, 12 + bob],
    [head, 0, bob],
  ] as const;
  return outline(stack(18, lower.h + 14 + bob, parts), "ink0");
}

/** Every pose of the student. Each is a list of pictures: at rest, breathing, blinking. */
export const heroSprites = /* @__PURE__ */ once(() => {
  const open = face("es", "es", "OO");
  const shut = face("ss", "OO", "ds");
  const happy = face("OO", "ss", "PP");
  const low = face("dd", "oo", "ds");
  const tired = face("OO", "ds", "OO");
  const asleep = face("ss", "OO", "oo");
  const behind = sprite(BACK_HEAD);
  return {
    walk: walkPoses(SPRITE_KEY),
    idle: [sidePose(STANDING_LEGS, 0, 0), sidePose(STANDING_LEGS, 0, 1)],
    front: [frontPose(open, STANDING), frontPose(open, STANDING, 1), frontPose(shut, STANDING)],
    happy: [frontPose(happy, STANDING)],
    cheer: [frontPose(happy, CHEERING)],
    wave: [frontPose(happy, WAVING)],
    sit: [frontPose(low, SITTING), frontPose(low, SITTING, 1), frontPose(shut, SITTING, 1)],
    sitUp: [frontPose(open, SITTING)],
    tired: [frontPose(tired, SLUMPED), frontPose(tired, SLUMPED, 1), frontPose(shut, SLUMPED, 1)],
    asleep: [frontPose(asleep, SITTING, 1), frontPose(asleep, SITTING, 2)],
    eat: [frontPose(happy, EATING, 0, EATING_KEY), frontPose(shut, EATING, 1, EATING_KEY)],
    back: [frontPose(behind, BACK_BODY), frontPose(behind, BACK_BODY, 1)],
    tumble: [frontPose(shut, TUMBLING)],
  };
});

/** The shopkeeper: standing, bowing, throwing a rice ball. */
export const keeperSprites = /* @__PURE__ */ once(() => ({
  stand: outline(
    sprite(`
.....wwwwww.....
...wwwwwwwwWW...
..wwwwwwwwwwWW..
..wwwwwwwwwwWW..
..WWWWWWWWWWVV..
..kssssssssssk..
.kksdkkssskksKk.
.kssssssssssssK.
.dsseesssseessd.
.dsseesssseessd.
.dpssssddssssPd.
..pskkkkkkkksP..
..sskksssskkss..
...dssssssssd...
....dddddddd....
..wwwwwddwwwww..
.wwwwwwwwwwwwWW.
wwwwwwwwwwwwwWWW
wwWwwwwwwwwwwWWW
wwWwbbbbbbbbwWWW
wwWwbbbbbbbbBWWW
ssWwbbbbbbbbBWss
ss.wbbbbbbbbB.ss
...wbbbbbbbbB...
...bbbbbbbbbB...
...bbbbbbbbBB...`),
    "ink0",
  ),
  bow: outline(
    sprite(`
................
................
................
................
................
.....wwwwww.....
...wwwwwwwwWW...
..wwwwwwwwwwWW..
.wwwwwwwwwwwwWW.
.wwwwwwwwwwwwWW.
.wwwwwwwwwwwwWW.
.WWWWWWWWWWWWVV.
..kkskkkkkkskk..
..kssssssssssK..
...ssssddssss...
..wwwddddddwww..
.wwwwwwwwwwwwWW.
wwwwwwwwwwwwwWWW
wwWwwwwwwwwwwWWW
wwWwbbbbbbbbwWWW
wwWwbbbbbbbbBWWW
.sswbbbbbbbbBss.
...wbbbbbbbbB...
...wbbbbbbbbB...
...bbbbbbbbbB...
...bbbbbbbbBB...`),
    "ink0",
  ),
  throw: outline(
    sprite(`
.....wwwwww...ss
...wwwwwwwwWW.ss
..wwwwwwwwwwWWww
..wwwwwwwwwwWWww
..WWWWWWWWWWVVww
..kssssssssssk.w
.kksdkkssskksKww
.kssssssssssssKw
.dsseesssseessdw
.dsseesssseessdw
.dpssssddssssPdw
..pskkkkkkkksPww
..sskkOOOOkkssww
...dssssssssdww.
....ddddddddww..
..wwwwwddwwwwww.
.wwwwwwwwwwwwW..
wwwwwwwwwwwwwW..
wwWwwwwwwwwwwW..
wwWwbbbbbbbbwW..
wwWwbbbbbbbbBW..
ssWwbbbbbbbbB...
ss.wbbbbbbbbB...
...wbbbbbbbbB...
...bbbbbbbbbB...
...bbbbbbbbBB...`),
    "ink0",
  ),
}));

/** The student on the town map, 8 dots high: two steps. */
export const miniSprites = /* @__PURE__ */ once(() =>
  [".b..B.", "..bB.."].map((feet) =>
    outline(sprite(".kkkk.\nkkkkkk\nksssks\n.seses\nffffff\n.jjjj.\n.jjjj.\n" + feet), "ink0"),
  ),
);
