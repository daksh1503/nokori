/**
 * Draws Nokori's window and button frames and its icon, dot by dot, and writes
 *   app/pixel-frames.css                      frames as CSS variables (--f-*)
 *   app/favicon.ico, app/icon.png, app/apple-icon.png
 *
 * Run `node scripts/draw-ui.mjs` in web/ after changing it and commit the
 * files it writes. No packages: the PNG encoder is at the end of this file.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const APP = fileURLToPath(new URL("../app/", import.meta.url));
const LINE = "#2a2036";
const NIGHT_LINE = "#0c0e24";

/** A square of dots. */
class Grid {
  constructor(w, h = w) {
    this.w = w;
    this.h = h;
    this.dots = Array.from({ length: w * h }, () => null);
  }
  dot(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.dots[y * this.w + x] = c;
    return this;
  }
  rect(x, y, w, h, c) {
    for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) this.dot(a, b, c);
    return this;
  }
  static fromRows(rows, key) {
    const g = new Grid(rows[0].length, rows.length);
    rows.forEach((row, y) => [...row].forEach((c, x) => c !== "." && g.dot(x, y, key[c])));
    return g;
  }
}

/** The dark outline round every object, with one dot off each corner. */
const outlined = (line) => new Grid(16).rect(1, 0, 14, 16, line).rect(0, 1, 16, 14, line);

/** Text box: a wooden frame with four nails and paper inside. */
function wooden(paper, [light, mid, dark], line = LINE) {
  const g = outlined(line).rect(1, 1, 14, 14, mid);
  g.rect(1, 1, 14, 1, light).rect(1, 1, 1, 14, light);
  g.rect(14, 2, 1, 13, dark).rect(2, 14, 13, 1, dark);
  g.rect(3, 3, 10, 10, dark).rect(4, 4, 9, 9, paper);
  for (const x of [2, 13]) for (const y of [2, 13]) g.dot(x, y, "#3c3050");
  return g;
}

/**
 * A key that can be pressed: light edge on top, thick dark edge below. Only
 * things you can press have the thick edge.
 */
function key([light, face, dark], line = LINE) {
  const g = outlined(line).rect(1, 1, 14, 14, face);
  g.rect(2, 1, 12, 1, light).rect(1, 2, 1, 10, light);
  return g.rect(1, 12, 14, 3, dark).dot(1, 12, face);
}
/** The same key held down: its lower edge is gone. */
const pressed = ([, face, dark], line = LINE) =>
  outlined(line).rect(1, 1, 14, 14, face).rect(1, 1, 14, 1, dark);
/** A key that is off: flat, no edges. */
const flat = (face, line) => outlined(line).rect(1, 1, 14, 14, face);
/** A sign: a flat board held by four nails. */
function sign(face, nail, line = LINE) {
  const g = flat(face, line);
  for (const x of [1, 14]) for (const y of [1, 14]) g.dot(x, y, nail);
  return g;
}
/** The same board under a cap of snow, two dots thick, hanging over at the ends. */
const snowy = (face) =>
  flat(face, LINE)
    .rect(1, 1, 14, 2, "#ffffff")
    .rect(1, 3, 2, 1, "#ffffff")
    .rect(13, 3, 2, 1, "#d8e4f0");
/** A field to write in: a dark line and a shadow at the top, as if cut in. */
const field = (paper, shade, line) =>
  outlined(line).rect(1, 1, 14, 14, paper).rect(1, 1, 14, 1, shade);

const WOOD = ["#e9c08a", "#cf9a62", "#7d4d3b"];
const WOOD_NIGHT = ["#cf9a62", "#a97049", "#553331"];
const KEY = ["#fff6dc", "#f4d9a0", "#b9814a"];
/** Duller by night, so that the main action is the brightest key. */
const KEY_NIGHT = ["#e2bd8c", "#cf9f6a", "#85583a"];
const BLUE = ["#6f8fdc", "#2f4a8f", "#1d2f63"];
const BLUE_NIGHT = ["#8aa6ee", "#3f62b4", "#263f80"];
const RED = ["#ee7a68", "#b83238", "#7c1f30"];
const YELLOW = ["#ffdc7a", "#f2b63c", "#b87a22"];
const PAPER = ["#ffffff", "#fffaf0", "#d9cfc0"];
const PAPER_NIGHT = ["#53636f", "#33404d", "#1a2029"];
const PAPER_NIGHT_LINE = "#8593a1";

/** name: [day, night]; one entry when both are the same. */
const FRAMES = {
  panel: [wooden("#fffaf0", WOOD), wooden("#26313c", WOOD_NIGHT, NIGHT_LINE)],
  key: [key(KEY), key(KEY_NIGHT)],
  "key-down": [pressed(KEY), pressed(KEY_NIGHT)],
  // By night the dark outline would sink into the paper: the light edge runs all round.
  action: [key(BLUE), key(BLUE_NIGHT, BLUE_NIGHT[0])],
  "action-down": [pressed(BLUE), pressed(BLUE_NIGHT, BLUE_NIGHT[0])],
  fix: [key(RED), key(RED, RED[0])],
  "fix-down": [pressed(RED), pressed(RED, RED[0])],
  "picked-down": [pressed(YELLOW)],
  off: [flat("#d8d2dc", "#8b8494")],
  sign: [sign("#e9b97c", "#7d4d3b")],
  plate: [sign("#2f4a8f", "#c9d6ff"), sign("#3f62b4", "#c9d6ff")],
  picked: [sign("#f2b63c", "#7d4d3b")],
  snow: [snowy("#e9b97c")],
  tag: [flat("#fffaf0", LINE)],
  slip: [flat("#fffaf0", LINE), flat("#33404d", PAPER_NIGHT_LINE)],
  "slip-key": [key(PAPER), key(PAPER_NIGHT, PAPER_NIGHT_LINE)],
  "slip-key-down": [pressed(PAPER), pressed(PAPER_NIGHT, PAPER_NIGHT_LINE)],
  field: [field("#ffffff", "#d9cfd6", LINE), field("#1a222b", "#0f141a", "#d3c6b4")],
  "field-bad": [field("#ffffff", "#f3cfd0", "#a32838"), field("#1a222b", "#0f141a", "#ffab98")],
};

/** The icon: a rice ball with a face, the picture of one hour. */
const ONIGIRI = [
  "................",
  "......kkkk......",
  ".....kwwwwk.....",
  "....kwwwwwwk....",
  "....kwwwwwwk....",
  "...kwwwwwwwwk...",
  "...kwwwwwwwwk...",
  "..kwwwwwwwwwsk..",
  "..kwwkwwwwkwsk..",
  ".kwwwkwwwwkwwsk.",
  ".kwppwwkkwwppsk.",
  ".kwwwnnnnnnwwsk.",
  ".kwwwnmnnnnwssk.",
  ".kswwnnnnnnsssk.",
  "..kkkkkkkkkkkk..",
  "................",
];
const ONIGIRI_KEY = {
  k: LINE,
  w: "#fffaf0",
  s: "#cfcbd2",
  p: "#f7a9a0",
  n: "#294c41",
  m: "#3c7049",
};

function main() {
  const day = [];
  const night = [];
  for (const [name, [d, n]] of Object.entries(FRAMES)) {
    day.push(`  --f-${name}: ${dataUrl(d)};`);
    if (n) night.push(`  --f-${name}: ${dataUrl(n)};`);
  }
  const css = `/* Made by scripts/draw-ui.mjs. Do not edit by hand. */
:root {
${day.join("\n")}
}

:root[data-theme="dark"] {
${night.join("\n")}
}
`;
  writeFileSync(APP + "pixel-frames.css", css);

  const ball = Grid.fromRows(ONIGIRI, ONIGIRI_KEY);
  const tile = new Grid(20).rect(0, 0, 20, 20, "#2f4a8f");
  ball.dots.forEach((c, i) => c && tile.dot(2 + (i % 16), 2 + Math.floor(i / 16), c));
  writeFileSync(APP + "icon.png", png(ball, 12));
  writeFileSync(APP + "apple-icon.png", png(tile, 9));
  writeFileSync(APP + "favicon.ico", ico([png(ball, 1), png(ball, 2), png(ball, 3)], [16, 32, 48]));
}

const dataUrl = (g) => `url("data:image/png;base64,${png(g, 6).toString("base64")}")`;

/** A PNG with a palette, each dot drawn as scale × scale pixels. */
function png(g, scale) {
  const colours = [null, ...new Set(g.dots.filter(Boolean))];
  const w = g.w * scale;
  const h = g.h * scale;
  const rows = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      rows[y * (w + 1) + 1 + x] = colours.indexOf(
        g.dots[Math.floor(y / scale) * g.w + Math.floor(x / scale)],
      );
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 3, 0, 0, 0], 8);
  const palette = Buffer.from(
    colours.flatMap((c) => (c ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : [0, 0, 0])),
  );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("PLTE", palette),
    chunk("tRNS", Buffer.from([0])),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}

function crc(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

/** An .ico file that holds PNG pictures. */
function ico(pngs, sizes) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let at = head.length;
  pngs.forEach((p, i) => {
    const o = 6 + 16 * i;
    head.set([sizes[i], sizes[i], 0, 0, 1, 0, 32, 0], o);
    head.writeUInt32LE(p.length, o + 8);
    head.writeUInt32LE(at, o + 12);
    at += p.length;
  });
  return Buffer.concat([head, ...pngs]);
}

main();
