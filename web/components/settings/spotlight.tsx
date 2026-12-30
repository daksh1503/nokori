import type { CSSProperties } from "react";

import { NotSavedSign, ThingSign, signSide } from "./room";
import { ROOM_WIDTH, THINGS, type Rect, type Thing } from "./things";

/** The shade begins so far above the room, over whatever stands on top of the page. */
const ABOVE = "12rem";

const across = (x: number) => `calc(50% + var(--u) * ${x - ROOM_WIDTH / 2})`;
const down = (y: number) => `calc(${ABOVE} + var(--u) * ${y})`;
const point = (x: number, y: number) => `${across(x)} ${down(y)}`;

/** Once round a rectangle, with the corners cut in steps of one dot. */
function round({ x, y, w, h }: Rect): string[] {
  const [r, b] = [x + w, y + h];
  return [
    [x + 2, y],
    [r - 2, y],
    [r - 2, y + 1],
    [r - 1, y + 1],
    [r - 1, y + 2],
    [r, y + 2],
    [r, b - 2],
    [r - 1, b - 2],
    [r - 1, b - 1],
    [r - 2, b - 1],
    [r - 2, b],
    [x + 2, b],
    [x + 2, b - 1],
    [x + 1, b - 1],
    [x + 1, b - 2],
    [x, b - 2],
    [x, y + 2],
    [x + 1, y + 2],
    [x + 1, y + 1],
    [x + 2, y + 1],
    [x + 2, y],
  ].map(([px, py]) => point(px!, py!));
}

/** All of the page but these places. Every ring is entered and left at the first corner. */
export function holesIn(lit: readonly Rect[]): string {
  const corner = "0% 0%";
  const outside = [corner, "100% 0%", "100% 100%", "0% 100%", corner];
  return `polygon(evenodd, ${[...outside, ...lit.flatMap((r) => [...round(r), corner])].join(", ")})`;
}

const shade = "rgb(20 16 34 / 0.62)";
const everyOtherDot: CSSProperties = {
  background: `conic-gradient(${shade} 25%, transparent 0 50%, ${shade} 0 75%, transparent 0) 0 0 / calc(var(--u) * 2) calc(var(--u) * 2), rgb(20 16 34 / 0.24)`,
};

/**
 * While a box is open the room grows dim and its thing stays in the light, with
 * its sign; `unsaved` says there that what it shows is not saved. Stands in the
 * page, not in the window, so it moves along with the room.
 */
export function Spotlight({ thing, unsaved }: { thing: Thing; unsaved: boolean }) {
  const { sign, lit } = THINGS[thing];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30">
      <div
        className="absolute inset-x-0 bottom-0 animate-appear"
        style={{ top: `calc(${ABOVE} * -1)`, clipPath: holesIn(lit), ...everyOtherDot }}
      />
      <div
        className={`absolute flex w-0 ${signSide(thing)}`}
        style={{ left: across(sign.x), top: `calc(var(--u) * ${sign.y})` }}
      >
        <span className={`flex flex-col gap-(--u) ${stackSide(thing)}`}>
          <ThingSign thing={thing} />
          {unsaved ? <NotSavedSign /> : null}
        </span>
      </div>
    </div>
  );
}

function stackSide(thing: Thing): string {
  if (thing === "limits") return "items-start";
  return thing === "name" ? "items-end" : "items-center";
}
