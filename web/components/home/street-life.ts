/**
 * What happens in the street when nothing happens. One small thing at a time,
 * after pauses of uneven length, so that it never looks like news and nobody can
 * wait for it. It only says what goes on and how far it is; home-scene.ts draws.
 */

/** A rice ball hops; the birds hop; the cat looks up; a neighbour passes; the student strolls. */
export type Happening = "ball" | "birds" | "cat" | "neighbour" | "stroll";

const LONG_MS = { ball: 700, birds: 2400, cat: 4200, stroll: 5600 };
/** Dots a second: nobody hurries here. */
const NEIGHBOUR_SPEED = 28;

/** How long each of them takes, in a street of this many dots. */
export const happeningMs = (what: Happening, width: number): number =>
  what === "neighbour" ? (width / NEIGHBOUR_SPEED) * 1000 : LONG_MS[what];

export const SHORTEST_PAUSE_MS = 3500;
export const LONGEST_PAUSE_MS = 11_000;

/** Pauses are more often short than long, and sometimes really long. */
export const pauseFor = (chance: number): number =>
  SHORTEST_PAUSE_MS + chance * chance * (LONGEST_PAUSE_MS - SHORTEST_PAUSE_MS);

export class StreetLife {
  /** What goes on now, and since when. */
  private running: { what: Happening; since: number } | null = null;
  private last: Happening | null = null;
  private nextAt: number | null = null;

  /** Dots from one end of the street to the other. */
  width = 0;

  constructor(private readonly random: () => number) {}

  /** Called with every picture. Returns what begins in it, if something does. */
  update(time: number, possible: readonly Happening[]): Happening | null {
    if (this.running && time - this.running.since >= happeningMs(this.running.what, this.width)) {
      this.running = null;
      this.nextAt = null;
    }
    if (this.running) return null;
    this.nextAt ??= time + pauseFor(this.random());
    const others = possible.filter((what) => what !== this.last);
    const choice = others.length ? others : possible;
    if (time < this.nextAt || !choice.length) return null;
    const what = choice[Math.floor(this.random() * choice.length)]!;
    this.running = { what, since: time };
    this.last = what;
    return what;
  }

  /**
   * Something real happens, so a new pause begins. The student and the rice are
   * needed for it; the others go on, because nobody vanishes in the middle of the street.
   */
  hush(): void {
    if (this.running?.what === "ball" || this.running?.what === "stroll") this.running = null;
    this.nextAt = null;
  }

  /** How much of it is done, 0 to 1; null while it does not go on. */
  progress(what: Happening, time: number): number | null {
    if (this.running?.what !== what) return null;
    return Math.max(0, Math.min(1, (time - this.running.since) / happeningMs(what, this.width)));
  }
}
