/**
 * The tiny renderer of Pixel town (docs/DESIGN.md §3 and §4). A drawing is a
 * grid of palette numbers plus two light grids (sun and lamps). Colours are
 * chosen only at the end, so day, night and lamp light are three readings of
 * the same dots. Nothing here touches the page until something is drawn.
 */
import { BIG_GLYPHS, SMALL_GLYPHS } from "./glyphs";

type Rgb = readonly [number, number, number];
/** How much light falls on a dot: 0 shade, 1 half, 2 full sun or full lamp light. */
export type Light = 0 | 1 | 2;
/** A palette name such as "wood2", or a palette number (0 is see-through). */
export type Ink = string | number;

type Tones = readonly [Rgb, Rgb, Rgb];
type Swatch = { shines: boolean; day: Tones; night: Tones };

export type ColourOptions = {
  /** Colour at night, away from lamps. */
  night?: string;
  /** Colour at night, under a lamp. */
  lamp?: string;
  /** Shines by itself: the day and night colours are used as they are. */
  shines?: boolean;
};

const parseHex = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

const map3 = (c: Rgb, f: (v: number, i: number) => number): Rgb => [
  f(c[0], 0),
  f(c[1], 1),
  f(c[2], 2),
];

const mix = (a: Rgb, b: Rgb, t: number): Rgb => map3(a, (v, i) => v + (b[i] - v) * t);

/** 15-bit colour, like the machines of 1993. */
const snap = (c: Rgb): Rgb =>
  map3(c, (v) => Math.round(Math.max(0, Math.min(31, Math.round(v / 8.226))) * 8.226));

const packed = ([r, g, b]: Rgb) => (255 << 24) | (b << 16) | (g << 8) | r;

const toHex = (c: Rgb) =>
  "#" +
  c
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

/**
 * The palette registry: the only thing in this folder that grows. It holds the
 * fixed colours below and the ramps of the student's own job colours.
 */
const swatches: (Swatch | null)[] = [null];
const numbers = new Map<string, number>();
const tableCache = new Map<string, Uint32Array>();

/** Registers one colour and returns its number. A name that exists is kept as it is. */
export function col(name: string, dayHex: string, o: ColourOptions = {}): number {
  const known = numbers.get(name);
  if (known !== undefined) return known;
  const shines = o.shines ?? false;
  const sun = parseHex(dayHex);
  const shade: Rgb = shines ? sun : [sun[0] * 0.63 + 6, sun[1] * 0.65 + 8, sun[2] * 0.8 + 18];
  const dark: Rgb = o.night
    ? parseHex(o.night)
    : shines
      ? sun
      : [sun[0] * 0.25 + 15, sun[1] * 0.27 + 15, sun[2] * 0.4 + 38];
  const lamp: Rgb = o.lamp
    ? parseHex(o.lamp)
    : shines
      ? dark
      : [sun[0] * 0.93 + 14, sun[1] * 0.78 + 6, sun[2] * 0.56 + 12];
  swatches.push({
    shines,
    day: [snap(shade), snap(mix(shade, sun, 0.5)), snap(sun)],
    night: [snap(dark), snap(mix(dark, lamp, 0.48)), snap(lamp)],
  });
  numbers.set(name, swatches.length - 1);
  return swatches.length - 1;
}

/** Registers a row of shades as name0, name1, … from light to dark. */
export function ramp(name: string, shades: readonly string[], o?: ColourOptions): void {
  shades.forEach((hex, i) => col(name + i, hex, o));
}

// ---- the fixed palette: colours of things, not roles ------------------------

ramp("ink", ["#2a2036", "#3c3050"]);
ramp("wood", ["#e9c08a", "#cf9a62", "#a97049", "#7d4d3b", "#553331", "#3a2530"]);
ramp("pla", ["#fbf0d8", "#ead9bb", "#cfb898", "#a88f7c"]); // plaster
ramp("tile", ["#93b0bf", "#6f8da4", "#557089", "#3f556f", "#2e3c55"]); // roof tiles
ramp("con", ["#ece4da", "#cfc6c0", "#aaa3a6", "#837d88", "#625d6d", "#474355"]); // concrete
ramp("asp", ["#a39ba4", "#8e8792", "#7a7482", "#666071"]); // asphalt
ramp("grn", ["#c3d877", "#8fb85a", "#5d9450", "#3c7049", "#294c41"]);
ramp("met", ["#f2f4ee", "#c9d3d6", "#97a5b0", "#6b788a", "#475064"]);
ramp("rust", ["#c98a62", "#a0603f"]);
ramp("cor", ["#a9d3c8", "#7fb3ab", "#5d8f8e", "#446f75"]); // painted corrugated wall
ramp("pay", ["#b7e08c", "#7cc05e", "#4a9449", "#2f6a40"]); // the green telephone
ramp("cloth", ["#fffaf0", "#e4dccf", "#bdb3b0"]);
ramp("nav", ["#5a6fa8", "#3f4f86", "#2d3763"]);
ramp("must", ["#ffdc7a", "#f2b63c", "#cf8528", "#94561f"]);
ramp("skin", ["#ffdcb8", "#f1b78d", "#c98566"]);
ramp("hair", ["#6b5a78", "#41344f", "#2a2036"]);
ramp("cat", ["#fffaf0", "#d9cfc9", "#f0a65a", "#c9743a"]);
ramp("pink", ["#f7a9a0", "#e07a7c", "#b14f63"]);
ramp("red", ["#ee6a57", "#cf3f3f", "#8f2a3a"]);
col("rice3", "#33403f"); // the seaweed round a rice ball
ramp("leaf", ["#b9cf7d", "#8aa85a", "#5f7d45"]);
ramp("wat", ["#a8dcd9", "#6fb6c4", "#4a8ba8"]);
ramp("enam", ["#7f9fe0", "#3f62b4", "#2f4a8f", "#22366d"]); // blue enamel street plates
ramp("lac", ["#4a3a56", "#33273f", "#251b30", "#6d5678"]); // dark lacquer inside the box
ramp("ceder", ["#ffe3ad", "#efbd7c", "#d5935a", "#a9683f", "#6f4032", "#472a2c"]); // bent cedar
ramp("indi", ["#8fa3d6", "#4d62a6", "#374a86", "#273462", "#1c2548"]); // the wrapping cloth
ramp("gohan", ["#ffffff", "#f7f1e4", "#ddd3d2", "#b3a7b4", "#7f748c"]);
ramp("nano", ["#fbe272", "#e9bf3a", "#7fa63f"]); // rape blossom of the vacations
ramp("curbY", ["#ffd84f", "#e0a92a"], { night: "#b98a3a", lamp: "#ffd84f" });
ramp("curbO", ["#f07b2e"], { lamp: "#f58a3c" }); // the kerb of the 7 days
ramp("rroad", ["#d95a50", "#b8403f"]);
ramp("tat", ["#d3cf92", "#bdb87a", "#a19c64", "#5b7a5c"]); // straw mats
ramp("wall", ["#e8d6b0", "#d8c29a", "#bfa682"]);
ramp("fusu", ["#f3ead2", "#e0d3b4", "#c3b38f"]); // paper doors

// The Big Futon: [day, night, under a lamp]
const FUTON_SHADES = [
  ["#ffd9c6", "#8d7a94", "#ffd2ba"],
  ["#f6a79b", "#80637f", "#ee9a8c"],
  ["#dd7580", "#6b4a6e", "#cf6c74"],
  ["#ad4a66", "#4d3560", "#9c4460"],
  ["#74324f", "#352850", "#662f4e"],
];
FUTON_SHADES.forEach(([day, night, lamp], i) => col("fut" + i, day, { night, lamp }));

// Glass with and without a light behind it.
col("wof0", "#a8ccd2", { night: "#34426b" });
col("wof1", "#7da7b6", { night: "#28335a" });
col("wof2", "#5f8799", { night: "#1f284b" });

// Things that keep their colour in any light: [name, day, night]
const SHINING = [
  ["win0", "#9fc4cc", "#ffe9a8"],
  ["win1", "#7da7b6", "#ffd074"],
  ["win2", "#5f8799", "#e79a4a"],
  ["win3", "#49697f", "#a65f3f"],
  ["cool0", "#d9ecec", "#fbfff0"],
  ["cool1", "#b3d2d6", "#dcf2de"],
  ["cool2", "#88afba", "#a6cfc4"],
  ["cool3", "#5f8799", "#6c9ca0"],
  ["lamp0", "#fff3c4", "#fff6cf"],
  ["lamp1", "#efd9a0", "#ffd98a"],
  ["sgn0", "#fffaf0", "#fff4cf"],
  ["sgn1", "#e4dccf", "#f3d79c"],
  ["sgi", "#2a2036", "#3a2036"],
  ["redl", "#cf3f3f", "#f0604c"],
  ["sky0", "#6fb2dc", "#141736"],
  ["sky1", "#8cc6e4", "#1a1f45"],
  ["sky2", "#abd8e8", "#232a57"],
  ["sky3", "#cde7e6", "#323766"],
  ["sky4", "#ece9cf", "#4b4676"],
  ["sky5", "#f8dfae", "#6b5583"],
  ["star0", "#6fb2dc", "#f4ecd0"],
  ["star1", "#8cc6e4", "#8a8fc0"],
  ["cl0", "#ffffff", "#3a4070"],
  ["cl1", "#e6eef0", "#2f3562"],
  ["cl2", "#c3dbe6", "#272d57"],
  ["hill0", "#9cc0b4", "#2b3260"],
  ["hill1", "#83aca6", "#242a54"],
  ["hill2", "#6b9698", "#1e2348"],
  ["far0", "#c9b9b0", "#2c2f58"],
  ["far1", "#b09fa2", "#25284e"],
  ["far2", "#8f8292", "#1e2043"],
  ["far3", "#766c82", "#191a38"],
  ["farw", "#dfeae6", "#f6c56e"],
  ["farv", "#c3d3d4", "#c98c55"],
  // the sky behind the seven houses, from midnight to midnight
  ["hr0", "#2b3568", "#0d102a"],
  ["hr1", "#46528c", "#151a3c"],
  ["hr2", "#8f86b0", "#2a2c58"],
  ["hr3", "#f0b48c", "#4a3f66"],
  ["hr4", "#ffe0a6", "#5a5478"],
  ["hr5", "#bfe2ea", "#33477a"],
  ["hr6", "#8fcbe8", "#2c4478"],
  ["hr7", "#8fcbe8", "#2c4478"],
  ["hr8", "#bfe2ea", "#33406f"],
  ["hr9", "#ffd79a", "#4c4470"],
  ["hr10", "#ee9a74", "#4b3560"],
  ["hr11", "#6d5a94", "#262650"],
  ["hr12", "#343c70", "#10142f"],
];
SHINING.forEach(([name, day, night]) => col(name, day, { night, shines: true }));

// ---- job colours -------------------------------------------------------------

/** Used when a saved job colour cannot be read. */
export const NEUTRAL_JOB = "#8b8494";
const OUTLINE_RGB = parseHex("#2a2036");
const CREAM_RGB = parseHex("#fffaf0");
/** A job colour is lightened until it stands out this much from the dark outline. */
const MIN_JOB_CONTRAST = 2.2;

/** "#abc" or "#AABBCC" as "#aabbcc"; anything else becomes the neutral colour. */
export function normalizeHex(value: string): string {
  const found = /^#(?:([0-9a-f]{3})|([0-9a-f]{6}))$/i.exec(value);
  if (!found) return NEUTRAL_JOB;
  const digits = found[2] ?? [...found[1]].map((c) => c + c).join("");
  return "#" + digits.toLowerCase();
}

function luminance(c: Rgb): number {
  const [r, g, b] = map3(c, (v) => {
    const s = Math.max(0, Math.min(255, v)) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The colour itself, a little warmer, and lighter if it would sink into the outline. */
function jobBase(hex: string): Rgb {
  const c = parseHex(hex);
  const isDark = (c[0] * 3 + c[1] * 6 + c[2]) / 10 < 90;
  const warm = mix(c, [255, 235, 200], isDark ? 0.16 : 0.05);
  let base = warm;
  for (let t = 0.05; t < 1 && contrast(base, OUTLINE_RGB) < MIN_JOB_CONTRAST; t += 0.05) {
    base = mix(warm, [236, 226, 214], t);
  }
  return base;
}

/**
 * Turns a saved job colour into a four-step ramp and returns its name: add 0
 * (light) to 3 (dark). Any #rgb or #rrggbb works; the rest becomes neutral.
 */
export function jobRamp(color: string): string {
  const hex = normalizeHex(color);
  const name = "job" + hex;
  if (numbers.has(name + 0)) return name;
  const base = jobBase(hex);
  const shades = [
    mix(base, [255, 236, 190], 0.42),
    base,
    mix(base, [42, 32, 70], 0.32),
    mix(base, [42, 32, 70], 0.58),
  ];
  shades.forEach((shade, i) =>
    col(name + i, toHex(shade), {
      night: toHex(
        mix(
          map3(shade, (v) => v * 0.5),
          [30, 30, 80],
          0.3,
        ),
      ),
      lamp: toHex([shade[0] + 10, shade[1] * 0.95 + 6, shade[2] * 0.88]),
    }),
  );
  return name;
}

/** The colour for a letter on a job colour: cream, or dark ink on light colours. */
export function jobInk(color: string): string {
  return contrast(jobBase(normalizeHex(color)), CREAM_RGB) < 2 ? "ink0" : "sgn0";
}

// ---- grids -------------------------------------------------------------------

/** The 4 × 4 pattern of ordered dithering, as shares between 0 and 1. */
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(
  (v) => (v + 0.5) / 16,
);

const bayerAt = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

/** Rounds a shade to a whole step; the part in between becomes a dither pattern. */
export const ditherStep = (value: number, x: number, y: number): number =>
  (value | 0) + (value % 1 > bayerAt(x, y) ? 1 : 0);

function missing(what: string): never {
  throw new Error(`pixel: no colour or glyph "${what}"`);
}

/** The palette number of a name. An unknown name is a mistake in a drawing, so it throws. */
export function colourNumber(ink: Ink): number {
  return typeof ink === "number" ? ink : (numbers.get(ink) ?? missing(ink));
}

/** Share of dots to fill: a number, or a function of the place in the box (0 to 1). */
export type Share = number | ((u: number, v: number) => number);

/** One drawing: palette numbers and light, w × h dots. Everything outside is clipped. */
export class Pic {
  readonly i: Uint16Array;
  /** Daylight per dot, 0 to 2. */
  readonly sun: Float32Array;
  /** Lamp light per dot, 0 to 2. */
  readonly lamp: Float32Array;
  /** Finished colourings of this drawing, kept for `stamp`. */
  readonly tints = new Map<string, HTMLCanvasElement>();

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.i = new Uint16Array(w * h);
    this.sun = new Float32Array(w * h).fill(2);
    this.lamp = new Float32Array(w * h);
  }

  dot(x: number, y: number, ink: Ink): this {
    x |= 0;
    y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.i[y * this.w + x] = colourNumber(ink);
    return this;
  }

  /** A filled rectangle; the outside is clipped. */
  rect(x: number, y: number, w: number, h: number, ink: Ink): this {
    const n = colourNumber(ink);
    for (let b = Math.max(0, y); b < Math.min(this.h, y + h); b++) {
      for (let a = Math.max(0, x); a < Math.min(this.w, x + w); a++) this.i[b * this.w + a] = n;
    }
    return this;
  }

  /** The outline of a rectangle. */
  box(x: number, y: number, w: number, h: number, ink: Ink): this {
    return this.rect(x, y, w, 1, ink)
      .rect(x, y + h - 1, w, 1, ink)
      .rect(x, y, 1, h, ink)
      .rect(x + w - 1, y, 1, h, ink);
  }

  /** Ordered dithering: fills a share of the dots of a box. */
  dither(x: number, y: number, w: number, h: number, ink: Ink, share: Share): this {
    const n = colourNumber(ink);
    const at = typeof share === "function" ? share : () => share;
    for (let b = 0; b < h; b++) {
      for (let a = 0; a < w; a++) {
        if (at(a / w, b / h) > bayerAt(x + a, y + b)) this.dot(x + a, y + b, n);
      }
    }
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, ink: Ink): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let k = 0; k <= n; k++) {
      this.dot(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), ink);
    }
    return this;
  }

  /** A hanging cable between two points. */
  wire(x0: number, y0: number, x1: number, y1: number, sag: number, ink: Ink): this {
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / (x1 - x0);
      this.dot(x, Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)), ink);
    }
    return this;
  }

  /** Copies another drawing onto this one; see-through dots stay as they are. */
  put(pic: Pic, x: number, y: number, flip = false): this {
    for (let b = 0; b < pic.h; b++) {
      for (let a = 0; a < pic.w; a++) {
        const n = pic.i[b * pic.w + (flip ? pic.w - 1 - a : a)];
        if (n) this.dot(x + a, y + b, n);
      }
    }
    return this;
  }

  /** Japanese shop lettering, 16 dots a character. */
  sign(text: string, x: number, y: number, ink: Ink, vertical = false): this {
    for (const ch of text) {
      this.glyph(BIG_GLYPHS[ch] ?? missing(ch), x, y, ink);
      if (vertical) y += 16;
      else x += 16;
    }
    return this;
  }

  /** Small figures and capitals, 7 dots high. */
  tiny(text: string, x: number, y: number, ink: Ink): this {
    for (const ch of text) {
      const rows = SMALL_GLYPHS[ch] ?? missing(ch);
      this.glyph(rows, x, y, ink);
      x += Math.max(...rows.map((row) => row.length)) + 1;
    }
    return this;
  }

  private glyph(rows: readonly string[], x: number, y: number, ink: Ink): void {
    rows.forEach((row, b) => {
      for (let a = 0; a < row.length; a++) if (row[a] === "#") this.dot(x + a, y + b, ink);
    });
  }

  /** Puts a box in the shade. */
  shade(x: number, y: number, w: number, h: number, light = 0): this {
    for (let b = Math.max(0, y); b < Math.min(this.h, y + h); b++) {
      for (let a = Math.max(0, x); a < Math.min(this.w, x + w); a++) {
        const k = b * this.w + a;
        this.sun[k] = Math.min(this.sun[k], light);
      }
    }
    return this;
  }

  /** A lamp's soft round pool of light. */
  pool(cx: number, cy: number, rx: number, ry: number, light: number): this {
    for (let y = Math.max(0, (cy - ry) | 0); y < Math.min(this.h, cy + ry); y++) {
      for (let x = Math.max(0, (cx - rx) | 0); x < Math.min(this.w, cx + rx); x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (d < 1) this.addLamp(x, y, light * (1 - d * d));
      }
    }
    return this;
  }

  /** The light that falls from a street lamp, wider towards the ground. */
  cone(cx: number, y0: number, y1: number, r0: number, r1: number, light: number): this {
    for (let y = Math.max(0, y0); y < Math.min(this.h, y1); y++) {
      const t = (y - y0) / (y1 - y0);
      const r = r0 + (r1 - r0) * t;
      for (let x = Math.max(0, (cx - r) | 0); x < Math.min(this.w, cx + r); x++) {
        const d = Math.abs(x - cx) / r;
        this.addLamp(x, y, light * (1 - d * d) * (1 - t * 0.55));
      }
    }
    return this;
  }

  private addLamp(x: number, y: number, light: number): void {
    const k = y * this.w + x;
    this.lamp[k] = Math.min(2, this.lamp[k] + light);
  }

  /**
   * The colours of every dot as RGBA numbers. night: 0 day to 1 night. Lamps to
   * the left of lampsTo are switched on.
   */
  pixels(night: number, lampsTo = Infinity): Uint32Array<ArrayBuffer> {
    const out = new Uint32Array(this.w * this.h);
    const lit = colourTable(night);
    const unlit = colourTable(night, true);
    for (let k = 0; k < this.i.length; k++) {
      const n = this.i[k];
      if (!n) continue;
      const x = k % this.w;
      const y = (k / this.w) | 0;
      const on = x < lampsTo;
      const light = night < 0.5 ? this.sun[k] : on ? this.lamp[k] : 0;
      out[k] = (on ? lit : unlit)[n * 3 + Math.min(2, ditherStep(light, x, y))];
    }
    return out;
  }

  /** The drawing as a canvas, one dot to a pixel. */
  draw(night: number, lampsTo = Infinity): HTMLCanvasElement {
    return toCanvas(this.pixels(night, lampsTo), this.w, this.h);
  }
}

function toCanvas(pixels: Uint32Array<ArrayBuffer>, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const image = new ImageData(new Uint8ClampedArray(pixels.buffer), w, h);
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return canvas;
}

/** Every colour at one level of night, three lights each. Unlit: lamps and windows are off. */
function colourTable(night: number, unlit = false): Uint32Array {
  const key = night + (unlit ? "x" : "");
  const kept = tableCache.get(key);
  if (kept?.length === swatches.length * 3) return kept;
  const table = new Uint32Array(swatches.length * 3);
  swatches.forEach((swatch, n) => {
    if (!swatch) return;
    swatch.night.forEach((tone, light) => {
      const dark = unlit && swatch.shines ? mix(tone, [30, 32, 70], 0.72) : tone;
      table[n * 3 + light] = packed(snap(mix(swatch.day[light], dark, night)));
    });
  });
  tableCache.set(key, table);
  return table;
}

// ---- sprites -----------------------------------------------------------------

/** One letter in a sprite's text stands for one palette name. */
export type SpriteKey = Readonly<Record<string, string>>;

/** A sprite from text: one letter a dot, "." for nothing. */
export function spr(text: string, key: SpriteKey): Pic {
  const rows = text
    .trim()
    .split("\n")
    .map((row) => row.trim());
  const pic = new Pic(Math.max(...rows.map((row) => row.length)), rows.length);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== ".") pic.dot(x, y, key[ch] ?? missing(`${ch} in a sprite`));
    });
  });
  return pic;
}

/** The same drawing with a one-dot line round it, so two dots wider and higher. */
export function outline(pic: Pic, ink: Ink): Pic {
  const out = new Pic(pic.w + 2, pic.h + 2);
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < pic.w && y < pic.h ? pic.i[y * pic.w + x] : 0;
  for (let y = -1; y <= pic.h; y++) {
    for (let x = -1; x <= pic.w; x++) {
      const n = at(x, y);
      if (n) out.dot(x + 1, y + 1, n);
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) {
        out.dot(x + 1, y + 1, ink);
      }
    }
  }
  return out;
}

/** Several drawings on top of each other, the last one in front. */
export function stack(
  w: number,
  h: number,
  parts: readonly (readonly [pic: Pic, x: number, y: number, flip?: boolean])[],
): Pic {
  const out = new Pic(w, h);
  for (const [pic, x, y, flip] of parts) out.put(pic, x, y, flip);
  return out;
}

/** Enough for day and night in every light; the steps of a sunset are painted again. */
const MAX_TINTS = 8;

/**
 * Draws a sprite. Its coloured pictures are kept with it, so do not change a
 * Pic after it was stamped. By day everything stands in the sun.
 */
export function stamp(
  g: CanvasRenderingContext2D,
  pic: Pic,
  x: number,
  y: number,
  night: number,
  lit: Light = 0,
  flip = false,
): void {
  const key = `${night}|${lit}${flip ? "f" : ""}`;
  let canvas = pic.tints.get(key);
  if (!canvas) {
    canvas = toCanvas(tintedPixels(pic, night, lit, flip), pic.w, pic.h);
    pic.tints.set(key, canvas);
    if (pic.tints.size > MAX_TINTS) {
      const oldest = pic.tints.keys().next();
      if (!oldest.done) pic.tints.delete(oldest.value);
    }
  }
  g.drawImage(canvas, Math.round(x), Math.round(y));
}

/** The colours `stamp` draws: the whole sprite in one light. */
export function tintedPixels(
  pic: Pic,
  night: number,
  lit: Light,
  flip = false,
): Uint32Array<ArrayBuffer> {
  const out = new Uint32Array(pic.w * pic.h);
  const table = colourTable(night);
  const light = night < 0.5 ? 2 : lit;
  for (let y = 0; y < pic.h; y++) {
    for (let x = 0; x < pic.w; x++) {
      const n = pic.i[y * pic.w + (flip ? pic.w - 1 - x : x)];
      if (n) out[y * pic.w + x] = table[n * 3 + light];
    }
  }
  return out;
}

/** A sprite and where it goes. `lit` is its light at night; `day` keeps its day colours. */
export type Placed = { pic: Pic; x: number; y: number; lit?: Light; flip?: boolean; day?: boolean };

/** Stamps a list from back to front. */
export function stampAll(
  g: CanvasRenderingContext2D,
  things: readonly Placed[],
  night: number,
): void {
  for (const t of things) stamp(g, t.pic, t.x, t.y, t.day ? 0 : night, t.lit ?? 2, t.flip);
}

/** A palette colour for CSS or fillStyle. */
export function css(name: string, night = 0, lit: Light = 2): string {
  const swatch = swatches[colourNumber(name)] ?? missing(name);
  return `rgb(${snap(mix(swatch.day[lit], swatch.night[lit], night)).join(",")})`;
}

/** Repeatable random numbers from 0 to 1: the same seed gives the same picture. Any whole number will do. */
export function seeded(seed: number): () => number {
  let state = Math.abs(seed) % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** A constant picture that is drawn the first time it is needed. */
export function once<T>(make: () => T): () => T {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
}
