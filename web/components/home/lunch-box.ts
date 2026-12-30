import type { Meter } from "@/lib/api";
import { leftKind } from "@/lib/facts";
import type { BentoFill, BentoPlaces } from "@/lib/pixel/model";

/*
 * Turns the engine's minutes into rice balls for the picture. One rice ball is
 * one hour. These counts are only drawn, never written: the words beside the
 * box come from the API's own figures (lib/words.ts).
 */

const BALL_MINUTES = 60;
const HALF_MINUTES = 30;
/** With less than this the student looks tired. */
const TIRED_BELOW_MINUTES = 240;

export const EMPTY_BOX: BentoFill = { rice: 0, half: false, wrapped: 0 };

/** The whole box is the limit that decides today: plain places, and the buffer at the side. */
export function boxPlaces(m: Pick<Meter, "capMinutes">, bufferMinutes: number): BentoPlaces {
  return {
    rice: Math.max(1, Math.ceil((m.capMinutes - bufferMinutes) / BALL_MINUTES)),
    wrapped: Math.ceil(bufferMinutes / BALL_MINUTES),
  };
}

/** What lies in the box: the time left with the buffer kept, and what is left of the buffer. */
export function boxFill(
  m: Pick<Meter, "bufferLeftMinutes" | "remainingMinutes">,
  bufferMinutes: number,
): BentoFill {
  const rice = Math.max(0, m.bufferLeftMinutes);
  const wrapped = m.bufferLeftMinutes >= 0 ? bufferMinutes : Math.max(0, m.remainingMinutes);
  const rest = rice % BALL_MINUTES;
  return {
    rice: Math.floor(rice / BALL_MINUTES),
    half: rest >= HALF_MINUTES,
    crumbs: rest > 0 && rest < HALF_MINUTES,
    wrapped: Math.floor(wrapped / BALL_MINUTES),
    wrappedHalf: wrapped % BALL_MINUTES >= HALF_MINUTES,
  };
}

const riceHalves = (f: BentoFill) => f.rice * 2 + (f.half ? 1 : 0);
const wrappedHalves = (f: BentoFill) => f.wrapped * 2 + (f.wrappedHalf ? 1 : 0);

const fillOf = (rice: number, wrapped: number): BentoFill => ({
  rice: rice >> 1,
  half: rice % 2 === 1,
  wrapped: wrapped >> 1,
  wrappedHalf: wrapped % 2 === 1,
});

/** How many half rice balls lie between two pictures. */
export const halvesBetween = (a: BentoFill, b: BentoFill): number =>
  Math.abs(riceHalves(a) - riceHalves(b)) + Math.abs(wrappedHalves(a) - wrappedHalves(b));

/**
 * The next picture on the way from one filling to another, `halves` half rice
 * balls further. The plain ones are eaten first; the wrapped ones come back first.
 */
export function stepTowards(from: BentoFill, to: BentoFill, halves: number): BentoFill {
  if (halvesBetween(from, to) <= halves) return to;
  let rice = riceHalves(from);
  let wrapped = wrappedHalves(from);
  for (let k = 0; k < halves; k++) {
    if (rice > riceHalves(to)) rice--;
    else if (wrapped > wrappedHalves(to)) wrapped--;
    else if (wrapped < wrappedHalves(to)) wrapped++;
    else rice++;
  }
  return fillOf(rice, wrapped);
}

/** The student is their own energy. */
export type Energy = "brisk" | "tired" | "spent" | "asleep";

export function energyFor(m: Meter, hasPermit: boolean): Energy {
  if (!hasPermit) return "spent";
  const kind = leftKind(m);
  if (kind === "over") return "asleep";
  if (kind === "none") return "spent";
  return m.bufferLeftMinutes < TIRED_BELOW_MINUTES ? "tired" : "brisk";
}
