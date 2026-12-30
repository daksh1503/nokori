import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { JOB_COLORS, isOffered, nextColor } from "@/components/settings/job-colors";
import { bufferFault, stepBuffer } from "@/components/settings/limits-boxes";
import { minuteIn } from "@/components/settings/wall-clock";

vi.mock("@/i18n/navigation", () => ({}));

type Rgb = [number, number, number];
type Eyes = "all" | "noRed" | "noGreen" | "noBlue";

/** What eyes without one kind of cone see (Machado, Oliveira and Fernandes 2009). */
const SEEN: Record<Eyes, [Rgb, Rgb, Rgb]> = {
  all: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  noRed: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  noGreen: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  noBlue: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

function linear(hex: string): Rgb {
  return [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
}

function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How far apart two colours look, times 100. Under 5 they are hard to tell apart. */
function distance(a: string, b: string, eyes: Eyes = "all"): number {
  const look = (hex: string) => {
    const c = linear(hex);
    return oklab(
      SEEN[eyes].map((row) => Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])) as Rgb,
    );
  };
  const [x, y] = [look(a), look(b)];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
const roles = ["action", "status-ok", "status-caution", "status-over"].flatMap((role) =>
  [...css.matchAll(new RegExp(`--${role}: (#[0-9a-f]{6});`, "g"))].map(
    (m) => [role, m[1]!] as const,
  ),
);

describe("job colours", () => {
  it("knows the roles of both themes", () => expect(roles).toHaveLength(8));

  it.each(JOB_COLORS.map((c) => [c.name, c.value]))("%s is no action and no status", (_, color) => {
    for (const [role, hex] of roles)
      expect(distance(color, hex), `${role} ${hex}`).toBeGreaterThan(12);
  });

  it.each(["all", "noRed", "noGreen", "noBlue"] as const)(
    "can be told apart by eyes: %s",
    (eyes) => {
      JOB_COLORS.forEach((a, i) =>
        JOB_COLORS.slice(i + 1).forEach((b) =>
          expect(distance(a.value, b.value, eyes), `${a.name}, ${b.name}`).toBeGreaterThan(9),
        ),
      );
    },
  );

  it("gives a new job a colour no other job has, and starts again when all are taken", () => {
    expect(nextColor([])).toBe(JOB_COLORS[0].value);
    expect(nextColor([{ color: "#0F766E" }, { color: "#f03a8c" }])).toBe(JOB_COLORS[1].value);
    expect(isOffered(nextColor(JOB_COLORS.map((c) => ({ color: c.value }))))).toBe(true);
  });

  it("does not offer colours of earlier versions", () => expect(isOffered("#C2410C")).toBe(false));
});

const RANGE = { least: 30, under: 480 };

describe("the keys of the safety buffer", () => {
  it.each([
    [90, 1, 120],
    [90, -1, 60],
    [100, 1, 120],
    [100, -1, 90],
    [30, -1, 30],
    [31, -1, 30],
    [10, 1, 30],
    [420, 1, 450],
    [450, 1, 450],
    [479, 1, 479],
  ] as const)("from %i, step %i: %i", (from, by, want) =>
    expect(stepBuffer(from, by, RANGE)).toBe(want),
  );
});

describe("a buffer the API would refuse", () => {
  it.each([
    [null, "bufferUnread"],
    [29, "bufferTooSmall"],
    [30, null],
    [479, null],
    [480, "bufferTooBig"],
  ] as const)("%s minutes: %s", (minutes, want) => expect(bufferFault(minutes, RANGE)).toBe(want));
});

describe("the clock on the wall", () => {
  const now = new Date("2026-12-28T15:05:00Z");
  it.each([
    ["Asia/Tokyo", 5],
    ["Asia/Kathmandu", 20 * 60 + 50],
    ["UTC", 15 * 60 + 5],
  ])("%s", (zone, want) => expect(minuteIn(zone, now)).toBe(want));
});
