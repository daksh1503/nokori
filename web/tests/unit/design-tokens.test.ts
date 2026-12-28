import { readFileSync } from "node:fs";
import { join } from "node:path";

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

/** The faces of the drawn frames (scripts/draw-ui.mjs). */
const faces = { fix: "#b83238", off: "#d8d2dc", sign: "#e9b97c", tag: "#fffaf0" };
/** What makes a key or a slip stand out from the paper: its brightest or darkest edge. */
const edges = {
  day: { key: "#2a2036", action: "#2a2036", fix: "#2a2036", slip: "#2a2036" },
  night: { key: "#cf9f6a", action: "#8aa6ee", fix: "#ee7a68", slip: "#8593a1" },
};
const slip = { day: "#fffaf0", night: "#33404d" };
const field = { day: "#ffffff", night: "#1a222b" };

describe.each([
  ["day", day],
  ["night", night],
] as const)("colour roles by %s", (name, c) => {
  const pairs: [string, string, string][] = [
    ...["ink", "soft", "link", "status-ok", "status-caution", "status-over"].flatMap(
      (role): [string, string, string][] => [
        [`${role} on paper`, c[role], c.paper],
        [`${role} on a slip`, c[role], slip[name]],
      ],
    ),
    ["ink in a field", c.ink, field[name]],
    ["placeholder in a field", c.soft, field[name]],
    ["ink on the sky", c.ink, c.sky],
    ["words on the main action", c["action-ink"], c.action],
    ["words on a key", c["key-ink"], c.key],
    ["words on a picked key", c["picked-ink"], c.picked],
    ["words on Fix", c["fix-ink"], faces.fix],
    ["words on a key that is off", c["off-ink"], faces.off],
    ...(["sign", "tag"] as const).map((f): [string, string, string] => [
      `words on ${f}`,
      c["key-ink"],
      faces[f],
    ]),
  ];
  it.each(pairs)("%s meets AA", (_, text, ground) => {
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(Object.entries(edges[name]))("a %s stands out from paper", (_, edge) => {
    expect(contrast(edge, c.paper)).toBeGreaterThanOrEqual(3);
  });
  it("the focus ring stands out from its own dark lines", () => {
    expect(contrast(c.ring, c["ring-line"])).toBeGreaterThanOrEqual(3);
  });
  it("actions, status and picked never share a colour", () => {
    const used = ["action", "picked", "status-ok", "status-caution", "status-over"].map(
      (r) => c[r],
    );
    expect(new Set([...used, faces.fix]).size).toBe(6);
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
