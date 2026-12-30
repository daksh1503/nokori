import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { townCanWrite } from "@/components/town/town-text";
import { ICONS, iconPath, type IconName } from "@/lib/icons";
import { THEME_COLORS } from "@/lib/theme";
import { TOWN_16, TOWN_8 } from "@/lib/town-letters";
import messages from "@/messages/en.json";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const css = read("app/globals.css");

function roles(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]),
  );
}
const day = roles(css.slice(css.indexOf(":root {"), css.indexOf(':root[data-theme="dark"]')));
const night = {
  ...day,
  ...roles(css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf("@theme inline"))),
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The colours in the middle and at the edge of a frame, from the picture itself. */
function coloursOf(picture: Buffer) {
  const parts: Record<string, Buffer> = {};
  for (let at = 8; at < picture.length;) {
    const size = picture.readUInt32BE(at);
    parts[picture.toString("latin1", at + 4, at + 8)] = picture.subarray(at + 8, at + 8 + size);
    at += size + 12;
  }
  const [width, height] = [parts.IHDR!.readUInt32BE(0), parts.IHDR!.readUInt32BE(4)];
  const dots = inflateSync(parts.IDAT!);
  // every row begins with one byte that is no dot
  const colourAt = (x: number, y: number) => {
    const n = dots[y * (width + 1) + 1 + x]! * 3;
    return `#${parts.PLTE!.subarray(n, n + 3).toString("hex")}`;
  };
  return { face: colourAt(width / 2, height / 2), outline: colourAt(width / 2, 0) };
}
const framesIn = (block: string) =>
  Object.fromEntries(
    [...block.matchAll(/--f-([\w-]+): url\("data:image\/png;base64,([^"]+)"\)/g)].map((m) => [
      m[1]!,
      coloursOf(Buffer.from(m[2]!, "base64")),
    ]),
  );
const [byDay, byNight] = read("app/pixel-frames.css").split(':root[data-theme="dark"]');
const dayFrames = framesIn(byDay!);
const frames = { day: dayFrames, night: { ...dayFrames, ...framesIn(byNight!) } };

describe.each([
  ["day", day],
  ["night", night],
] as const)("colour roles by %s", (name, c) => {
  const drawn = frames[name];
  const pairs: [string, string, string][] = [
    ...["ink", "soft", "link", "status-ok", "status-caution", "status-over"].flatMap(
      (role): [string, string, string][] => [
        [`${role} on paper`, c[role], c.paper],
        [`${role} on a slip`, c[role], drawn.slip!.face],
      ],
    ),
    ["ink in a field", c.ink, drawn.field!.face],
    ["placeholder in a field", c.soft, drawn.field!.face],
    ["ink on the sky", c.ink, c.sky],
    ["words on the main action", c["action-ink"], c.action],
    ["words on a key", c["key-ink"], c.key],
    ["words on a picked key", c["picked-ink"], c.picked],
    ["words on Fix", c["fix-ink"], drawn.fix!.face],
    ["words on a key that is off", c["off-ink"], drawn.off!.face],
    ...(["sign", "tag"] as const).map((f): [string, string, string] => [
      `words on ${f}`,
      c["key-ink"],
      drawn[f]!.face,
    ]),
  ];
  it.each(pairs)("%s meets AA", (_, text, ground) => {
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
  });
  it.each([
    ["panel", "paper"],
    ["key", "key"],
    ["action", "action"],
    ["picked", "picked"],
  ])("a drawn %s has the colour that its words are checked on", (frame, role) => {
    expect(drawn[frame]!.face).toBe(c[role]);
  });
  it.each(["key", "action", "fix", "slip"])("a %s stands out from paper", (frame) => {
    // by night a key has a dark outline, and its bright face stands out
    const edge = drawn[frame]![name === "night" && frame === "key" ? "face" : "outline"];
    expect(contrast(edge, c.paper)).toBeGreaterThanOrEqual(3);
  });
  it("the focus ring stands out from its own dark lines", () => {
    expect(contrast(c.ring, c["ring-line"])).toBeGreaterThanOrEqual(3);
  });
  it("actions, status and picked never share a colour", () => {
    const used = ["action", "picked", "status-ok", "status-caution", "status-over"].map(
      (r) => c[r],
    );
    expect(new Set([...used, drawn.fix!.face]).size).toBe(6);
  });
});

it("the browser bar has the colour of the sky", () => {
  expect(THEME_COLORS).toEqual({ light: day.sky, dark: night.sky });
});

describe("icons", () => {
  it.each(Object.keys(ICONS) as IconName[])("%s is 12 × 12 dots", (name) => {
    const rows = ICONS[name].split("|");
    expect(rows).toHaveLength(12);
    for (const row of rows) expect(row).toMatch(/^[.#]{12}$/);
    expect(iconPath(name)).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
  });
});

describe("pixel faces", () => {
  const drawn: Record<string, string> = JSON.parse(read("scripts/fonts/characters.json"));
  it.each([
    ["Town 16", TOWN_16, drawn.town16],
    ["Town 8", TOWN_8, drawn.town8],
  ])("%s: the app knows exactly the letters the font has", (_, known, font) => {
    expect([...known].sort().join("")).toBe([...font!].sort().join(""));
  });
  it("never mix with the reading face in one text", () => {
    expect(townCanWrite("4–10 Jan, 13h\u00a030m", "small")).toBe(true);
    expect(townCanWrite("còn 3 giờ", "big")).toBe(false);
  });
});

it("the Japanese font has every Japanese character the app shows", () => {
  const drawn: Record<string, string> = JSON.parse(read("scripts/fonts/characters.json"));
  const have = new Set(drawn["zen-kaku"]);
  const used = [...JSON.stringify(messages)].filter((c) => c >= "\u3000" && c <= "\uffef");
  expect(used.length).toBeGreaterThan(0);
  expect(used.filter((c) => !have.has(c))).toEqual([]);
});
