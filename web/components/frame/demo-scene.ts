import { Pic, seeded } from "@/lib/pixel/px";

/** What is above each screen: the sign of the demo hangs from it. "page": the plain sky of the page itself. */
export type Above = "sky" | "page" | "ceiling";

export const aboveOf = (path: string): Above =>
  path.startsWith("/settings") ? "ceiling" : path.startsWith("/calendar") ? "page" : "sky";

export type HungSign = { x: number; y: number; width: number };

/** The place above the screen goes on up here, and two cords hold the sign. */
export function abovePic(width: number, height: number, above: Above, sign: HungSign): Pic {
  const p = new Pic(width, height);
  if (above === "ceiling") {
    p.rect(0, 0, width, height, "wood2");
    // the same boards as in the room under it
    for (let x = 0; x < width; x += 16) p.rect(x, 0, 1, height, "wood3");
    p.lamp.fill(0.95);
  } else if (above === "sky") {
    p.rect(0, 0, width, height, "sky0");
    const random = seeded(11);
    for (let k = 0; k < width / 14; k++) {
      const x = (random() * width) | 0;
      p.dot(x, (random() * height) | 0, random() < 0.4 ? "star0" : "star1");
    }
  }
  for (const x of [sign.x + 5, sign.x + sign.width - 7])
    p.rect(x, 0, 2, sign.y + 1, "wood4").rect(x, 0, 1, sign.y + 1, "wood1");
  return p;
}
