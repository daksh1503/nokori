import type { DateString, TimeString } from "@/lib/api";
import type { Road } from "@/lib/pixel/road";

/* Short times for narrow plots, and places for the words on the road. */

/** "9", "15:30"; an end at midnight is "24". */
export function shortTime(time: TimeString, isEnd = false): string {
  if (isEnd && time === "00:00") return "24";
  return time.replace(/^0(?=\d:)/, "").replace(":00", "");
}

/** CSS pixels of `text-label`, the size of every label on a drawing, at the usual text size. */
export const LABEL_FONT = 13;

const WIDTHS: Record<string, number> = { ":": 0.29, "–": 0.6, " ": 0.26, "1": 0.45 };

/** About how wide a text is, in CSS pixels. A little too much rather than too little. */
export const textWidth = (text: string, fontSize: number): number =>
  Math.ceil([...text].reduce((sum, c) => sum + (WIDTHS[c] ?? 0.59) * fontSize, 0));

/** Plots at least this wide (CSS pixels) show the job's name and full times. */
const ROOM_FOR_NAMES = 92;
/** Outline and padding of a label, left and right together. */
const LABEL_EDGE = 6;
/** The frame of a wooden sign is thicker by this. */
const SIGN_EDGE = 3;
/** The houses of "7 days" on the smallest phones: narrower than the plots of the map there. */
const TIGHT = 42;
/** The longest day plate, and the longest line of times that cannot be broken. */
const LONGEST_PLATE = "Wed 30";
const LONGEST_TIME = { short: "15:30", long: "09:00–15:30" };

/**
 * The labels of one plot in CSS pixels. `scale` is how much larger the student has
 * set the text: all labels grow with it, a plate then takes two lines, and the
 * times and signs stop growing where they fill the plot (the day's box has them in full size).
 */
export type LabelSizes = {
  names: boolean;
  /** Width a line of text can have. */
  room: number;
  plate: { font: number; lines: 1 | 2; height: number };
  sign: { font: number; height: number };
  times: { font: number; line: number };
};

export function labelSizes(cellWidth: number, scale = 1): LabelSizes {
  const names = cellWidth >= ROOM_FOR_NAMES * scale;
  const room = cellWidth - LABEL_EDGE;
  const font = LABEL_FONT * scale;
  const longest = textWidth(names ? LONGEST_TIME.long : LONGEST_TIME.short, 100) / 100;
  const times = Math.max(LABEL_FONT, Math.min(font, Math.floor(room / longest)));
  const lines =
    (scale > 1.15 || cellWidth < TIGHT) && textWidth(LONGEST_PLATE, font) > room ? 2 : 1;
  const sign = Math.max(
    LABEL_FONT,
    Math.min(font, Math.floor(((room - SIGN_EDGE) * 100) / textWidth("24h+", 100))),
  );
  return {
    names,
    room,
    plate: { font, lines, height: Math.ceil(lines * font * LEADING) + 4 },
    // "3h", "30m" and "left" stand under each other on a narrow sign
    sign: { font: sign, height: Math.ceil((names ? 2 : 3) * sign * LEADING) + 9 },
    times: { font: times, line: Math.ceil(times * LEADING) + 1 },
  };
}
/** Line height of every label, as in the class `leading-[1.08]`. */
const LEADING = 1.08;

/** "17–22" on one line, or "17:30–" and "22:30" on two when the plot is narrow. */
export function timeLines(
  start: TimeString,
  end: TimeString,
  room: number,
  font = LABEL_FONT,
): string[] {
  const [a, b] = [shortTime(start), shortTime(end, true)];
  const whole = `${a}–${b}`;
  return textWidth(whole, font) <= room ? [whole] : [`${a}–`, b];
}

export type LabelKind = "over" | "month" | "vacation" | "limits";
export type RoadLabel = {
  key: string;
  kind: LabelKind;
  text: string;
  row: number;
  /** CSS pixels from the left edge of the map. */
  left: number;
  width: number;
};

export type WantedLabel = {
  key: string;
  kind: LabelKind;
  text: string;
  width: number;
  /** The days it speaks of. */
  from: DateString;
  to: DateString;
  /** Said instead when the whole text has no room. A label with one is never left out. */
  short?: { text: string; width: number };
  /** Only rows that belong to these days from Monday to Sunday. */
  wholeWeeks?: boolean;
};

type Part = { row: number; left: number; right: number; days: number };
/** Road that is not free, in CSS pixels. */
export type Taken = { row: number; left: number; right: number };

/** Free road at both ends for the tunnels, and at the head of a futon for its face, in dots. */
const TUNNEL = 12;
const FUTON_HEAD = 20;
const GAP = 6;

/** The pieces of road that belong to some days, one for each row, in CSS pixels. */
export function roadParts(road: Road, unit: number, from: DateString, to: DateString): Part[] {
  const parts: Part[] = [];
  const half = road.cell / 2;
  for (const plot of road.plots) {
    if (plot.date < from || plot.date > to) continue;
    const last = parts[parts.length - 1];
    if (last?.row === plot.r) {
      last.right = (plot.x + half) * unit;
      last.days++;
    } else {
      const left = (plot.x - half) * unit;
      parts.push({ row: plot.r, left, right: (plot.x + half) * unit, days: 1 });
    }
  }
  return parts;
}

/**
 * Finds a place for each label, the most important first. None lies on another
 * or on the face of a futon, and they keep clear of the student and then of the
 * arrows wherever there is road enough. A label without a place is left out,
 * because its fact also stands in the text box; only a stretch over a limit
 * always has its label, shorter if need be.
 */
export function placeLabels(
  road: Road,
  unit: number,
  wanted: WantedLabel[],
  sleeping: Days[],
  things: { student: Taken[]; arrows: Taken[] } = { student: [], arrows: [] },
): RoadLabel[] {
  const taken: Taken[] = sleeping.flatMap(({ from, to }) =>
    roadParts(road, unit, from, to)
      .slice(0, 1)
      .map((p) => ({ row: p.row, left: p.left, right: p.left + FUTON_HEAD * unit })),
  );
  const labels: RoadLabel[] = [];
  for (const want of wanted) {
    const place = findPlace(road, unit, want, taken, things);
    if (!place) continue;
    taken.push({ row: place.row, left: place.left, right: place.left + place.width });
    labels.push({ key: want.key, kind: want.kind, ...place });
  }
  return labels;
}

type Days = { from: DateString; to: DateString };
type Place = { row: number; left: number; width: number; text: string };

function findPlace(
  road: Road,
  unit: number,
  want: WantedLabel,
  taken: Taken[],
  { student, arrows }: { student: Taken[]; arrows: Taken[] },
): Place | null {
  const edge = { left: TUNNEL * unit, right: (road.width - TUNNEL) * unit };
  const parts = roadParts(road, unit, want.from, want.to).filter(
    (p) => !want.wholeWeeks || p.days === road.perRow,
  );
  const texts = [want, ...(want.short ? [want.short] : [])];
  for (const { text, width: wish } of texts) {
    const width = Math.min(wish, edge.right - edge.left);
    for (const avoid of [[...taken, ...student, ...arrows], [...taken, ...student], taken]) {
      for (const p of parts) {
        const lo = Math.max(edge.left, p.left + 4);
        const hi = Math.min(edge.right, p.right) - width;
        const left = freeFrom(p.row, lo, hi, width, avoid);
        if (left !== null) return { row: p.row, left, width, text };
      }
    }
  }
  return want.short ? besideItsDays(edge, parts, want.short, taken) : null;
}

/** For a stretch too short for any words: on its row, as near to its first day as there is room. */
function besideItsDays(
  edge: { left: number; right: number },
  parts: Part[],
  { text, width }: { text: string; width: number },
  taken: Taken[],
): Place | null {
  for (const p of parts) {
    const left =
      freeFrom(p.row, Math.max(edge.left, p.left), edge.right - width, width, taken) ??
      freeFrom(p.row, edge.left, edge.right - width, width, taken);
    if (left !== null) return { row: p.row, left, width, text };
  }
  return null;
}

/** The first free place from lo to hi, or null. */
function freeFrom(row: number, lo: number, hi: number, width: number, taken: Taken[]) {
  for (let left = lo; left <= hi; left += 3) {
    const hit = taken.some(
      (t) => t.row === row && left < t.right + GAP && left + width > t.left - GAP,
    );
    if (!hit) return left;
  }
  return null;
}
