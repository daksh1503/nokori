/*
 * The colours of the sky over the app at each minute of the day (SPEC §9.1).
 * Every stop is deep enough for white text and for --deck-muted at WCAG AA;
 * tests/unit/sky.test.ts checks all 1440 minutes.
 */

export type Rgb = readonly [number, number, number];
export type Sky = {
  top: Rgb;
  mid: Rgb;
  low: Rgb;
  /** 0 = none, 1 = a clear night. */
  stars: number;
};

const hex = (h: string): Rgb => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

type Key = { at: number; top: string; mid: string; low: string; stars: number };

const KEYS: Key[] = [
  { at: 0, top: "#050916", mid: "#0b1536", low: "#1b2c63", stars: 1 },
  { at: 270, top: "#070c22", mid: "#15204f", low: "#3b3a7a", stars: 0.8 },
  { at: 345, top: "#12204f", mid: "#4a3a7c", low: "#944159", stars: 0.15 },
  { at: 420, top: "#103a78", mid: "#2c4f92", low: "#84506e", stars: 0 },
  { at: 540, top: "#0b3f86", mid: "#1155a0", low: "#175a9f", stars: 0 },
  { at: 900, top: "#0b3f86", mid: "#1155a0", low: "#175a9f", stars: 0 },
  { at: 1005, top: "#12386f", mid: "#564578", low: "#98452f", stars: 0 },
  { at: 1080, top: "#0d1c47", mid: "#4b2c69", low: "#8f3a3a", stars: 0.2 },
  { at: 1170, top: "#080f2a", mid: "#1c2252", low: "#472f64", stars: 0.7 },
  { at: 1290, top: "#050916", mid: "#0b1536", low: "#1b2c63", stars: 1 },
  { at: 1440, top: "#050916", mid: "#0b1536", low: "#1b2c63", stars: 1 },
];

/** How much of the horizon's light a cloud adds at its brightest (sky.tsx). */
export const CLOUD = 0.09;

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** The sky at a minute of the day (0–1440; wraps around midnight). */
export function skyAt(minute: number): Sky {
  const m = ((minute % 1440) + 1440) % 1440;
  const i = KEYS.findIndex((k, n) => m >= k.at && m <= (KEYS[n + 1]?.at ?? 1440));
  const a = KEYS[i]!;
  const b = KEYS[i + 1] ?? a;
  const t = b.at === a.at ? 0 : (m - a.at) / (b.at - a.at);
  return {
    top: mix(hex(a.top), hex(b.top), t),
    mid: mix(hex(a.mid), hex(b.mid), t),
    low: mix(hex(a.low), hex(b.low), t),
    stars: a.stars + (b.stars - a.stars) * t,
  };
}

export const rgb = (c: Rgb) => `rgb(${c.map((v) => Math.round(v)).join(" ")})`;

/** The same sky as a CSS gradient: the fallback under the shader. */
export function skyGradient(minute: number): string {
  const s = skyAt(minute);
  return `linear-gradient(to bottom, ${rgb(s.top)} 0%, ${rgb(s.mid)} 55%, ${rgb(s.low)} 100%)`;
}
