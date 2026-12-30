import { iris, type Point, type Timers } from "@/lib/pixel/stage";

/** The circle for something that opens on the spot: it must be as quick as the plain fade was. */
export const QUICK_MS = { closed: 70, open: 60 };
const STEPS = 6;

/** Plays the closing circle in a few steps; a slow device leaves steps out and is not later. */
export async function quickCircle(
  g: CanvasRenderingContext2D,
  o: {
    width: number;
    height: number;
    centre: Point;
    to: keyof typeof QUICK_MS;
    timers: Timers;
    isSkipped?: () => boolean;
  },
): Promise<boolean> {
  const ms = QUICK_MS[o.to];
  const start = o.timers.now;
  const share = () => Math.min(1, (Math.floor(((o.timers.now - start) / ms) * STEPS) + 1) / STEPS);
  for (let done = share(); done < 1 && !o.isSkipped?.(); done = share()) {
    iris(g, o.width, o.height, o.centre, (o.to === "open" ? done : 1 - done) ** 1.6);
    if (await o.timers.wait(ms / STEPS)) continue;
    // the town is gone: the window must not stay dark
    iris(g, o.width, o.height, o.centre, 1);
    return false;
  }
  iris(g, o.width, o.height, o.centre, o.to === "open" ? 1 : 0);
  return true;
}
