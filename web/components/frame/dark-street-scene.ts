import { torchSprite } from "@/lib/pixel/extra";
import type { StreetColors } from "@/lib/pixel/model";
import { heroSprites } from "@/lib/pixel/people";
import { css, type Pic, stamp } from "@/lib/pixel/px";
import { catSprites } from "@/lib/pixel/sprites";
import type { Frame, Grid } from "@/lib/pixel/stage";
import { blockPic, SQUARE_HEIGHT, SQUARE_WALK, squareLeft, squarePic } from "@/lib/pixel/street";
import { drawFarTown } from "@/lib/pixel/far";
import { BLOCK_GROUND, BLOCK_WIDTH, farTownPic, moonPic, skyPic } from "@/lib/pixel/town";

/*
 * The street on the evening the power is out: every lamp and window is dark,
 * and the student looks for the way with a torch. Where the light falls, the
 * street shows its colours of the day. It is night here in both themes.
 */

const NIGHT = 1;
const LAMPS_OFF = -1;
const COLORS: StreetColors = { slips: ["#c2410c", "#0f766e"] };

const BLOCK_LEFT = -40;
/** Where the student stands in the wide street, and how far below the kerb. */
const WIDE_HERO = { x: 236, below: 14 };
/** Room for the text box under the wide street. */
const WIDE_ROOM = 84;

const BEAM_LENGTH = 86;
const BEAM_END = 22;

type Street = { dark: HTMLCanvasElement; lit: HTMLCanvasElement };
const streets = new WeakMap<Pic, Street>();

/** The same street twice: with the lamps off, and as the torch shows it. */
function twice(pic: Pic): Street {
  const kept = streets.get(pic);
  if (kept) return kept;
  const made = { dark: pic.draw(NIGHT, LAMPS_OFF), lit: pic.draw(0) };
  streets.set(pic, made);
  return made;
}

/** panelTop: the dot where the text box begins; on phones the street ends there. */
export function drawDarkStreet(
  { g, stage, time }: Frame,
  { width: W, height: H, wide }: Grid,
  panelTop: number,
): void {
  const horizon = wide ? 170 : 150;
  const sky = stage.pic(`sky${W}x${H}`, () => skyPic(W, H, horizon));
  stamp(g, sky, 0, 0, NIGHT);
  stamp(g, moonPic(), W * 0.78, horizon * 0.36, NIGHT, 2);

  // the student stands clear of the text box, also in a low window
  const wideFoot = Math.min(H - WIDE_ROOM + WIDE_HERO.below, panelTop - 3);
  const top = wide ? wideFoot - WIDE_HERO.below - BLOCK_GROUND : panelTop - SQUARE_HEIGHT + 2;
  const street = wide
    ? twice(stage.pic("block", () => blockPic(COLORS)))
    : twice(stage.pic(`square${W}`, () => squarePic(W, COLORS)));
  const lefts = wide ? repeated(BLOCK_LEFT, BLOCK_WIDTH, W) : [0];
  if (wide) {
    const far = twice(stage.pic("far", farTownPic));
    drawFarTown(g, far.dark, {
      width: W,
      y: top + BLOCK_GROUND - far.dark.height,
      shift: 60,
    });
  }
  g.fillStyle = css("ink0");
  g.fillRect(0, top + (wide ? BLOCK_GROUND : SQUARE_HEIGHT), W, H);
  for (const x of lefts) g.drawImage(street.dark, x, top);

  const hero = heroSprites().idle[time % 1900 > 1100 ? 1 : 0]!;
  const x = wide ? WIDE_HERO.x : squareLeft(W) + 30;
  const foot = wide ? top + BLOCK_GROUND + WIDE_HERO.below : top + SQUARE_WALK;
  const hand = { x: x + 20, y: foot - 17 };
  const sweep = Math.sin(time / 1100) * 8;
  eachBeamRun(hand, sweep, (bx, by) => {
    for (const left of lefts) g.drawImage(street.lit, bx - left, by - top, 2, 2, bx, by, 2, 2);
  });
  stamp(g, hero, x, foot - hero.h, NIGHT, 1);
  stamp(g, torchSprite(), x + 13, foot - 19, 0, 2, true);
  const cat = catSprites().sit[time % 3600 < 900 && time > 0 ? 1 : 0]!;
  stamp(g, cat, x - 16, foot - 13, NIGHT, 1);
}

function repeated(first: number, step: number, end: number): number[] {
  const places: number[] = [];
  for (let x = first; x < end; x += step) places.push(x);
  return places;
}

/** Calls back for each 2 × 2 dots of light: a cone with a round end and loose edges. */
function eachBeamRun(
  from: { x: number; y: number },
  sweep: number,
  light: (x: number, y: number) => void,
): void {
  const even = (n: number) => Math.round(n / 2) * 2;
  for (let i = 0; i < BEAM_LENGTH; i += 2) {
    const past = Math.max(0, i - (BEAM_LENGTH - BEAM_END)) / BEAM_END;
    const half = (3 + i * 0.3) * Math.sqrt(1 - past * past);
    const middle = from.y - i * 0.18 + (sweep * i) / BEAM_LENGTH;
    for (let q = -Math.floor(half / 2) * 2; q < half; q += 2) {
      const inside = Math.abs(q) < half * 0.7;
      if (inside || (q / 2 + i / 2) % 2 === 0) light(even(from.x + i), even(middle) + q);
    }
  }
}
