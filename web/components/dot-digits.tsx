import { useTranslations } from "next-intl";
import { Fragment } from "react";

/*
 * LED digits (SPEC §9.1): a 5×7 dot matrix, like the displays on Japanese
 * platforms. Every dot is always there and only its light changes, so a new
 * number never moves the layout. Decoration: aria-hidden, with the same
 * figure in words beside it.
 */

/** 5 columns × 7 rows, "#" lit. */
const GLYPHS: Record<string, string> = {
  "0": ".###.#...##...##...##...##...#.###.",
  "1": "..#...##....#....#....#....#...###.",
  "2": ".###.#...#....#...#...#...#...#####",
  "3": ".###.#...#....#..##.....##...#.###.",
  "4": "...#...##..#.#.#..#.#####...#....#.",
  "5": "######....####.....#....##...#.###.",
  "6": "..##..#...#....####.#...##...#.###.",
  "7": "#####....#...#...#....#....#....#..",
  "8": ".###.#...##...#.###.#...##...#.###.",
  "9": ".###.#...##...#.####....#...#..##..",
  h: "#....#....#.##.##..##...##...##...#",
  m: "..........##.#.#.#.##.#.##.#.##.#.#",
  " ": "...................................",
  // A cell with no figure in it: its dots are there, dark.
  _: "...................................",
};

export const DOT_COLUMNS = 5;
export const DOT_ROWS = 7;

/** The lit cells of a character, as [column, row] pairs. */
export function litDots(ch: string): [number, number][] {
  const g = GLYPHS[ch] ?? GLYPHS[" "]!;
  const out: [number, number][] = [];
  for (let i = 0; i < g.length; i++)
    if (g[i] === "#") out.push([i % DOT_COLUMNS, Math.floor(i / DOT_COLUMNS)]);
  return out;
}

/** Every dot of the cell that starts at column `at`, as one path. */
function unlit(at: number): string {
  const r = 0.36;
  return Array.from({ length: DOT_COLUMNS * DOT_ROWS }, (_, n) => {
    const left = +(at + (n % DOT_COLUMNS) + 0.5 - r).toFixed(2);
    return `M${left} ${Math.floor(n / DOT_COLUMNS) + 0.5}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }).join("");
}

/**
 * `text` in lit dots over a panel of unlit ones. Units ("h", "m") are drawn
 * at a lower light than the figures. Colour comes from `currentColor`; size
 * from the width given by the caller.
 */
export function DotDigits({
  text,
  intro = false,
  dark = false,
  className = "",
}: {
  /** "_" leaves a cell dark, so 1h and 10h take the same room. */
  text: string;
  /** Every dot unlit, while the figure is on its way. */
  dark?: boolean;
  /** Lights the columns one after another, once. */
  intro?: boolean;
  className?: string;
}) {
  const chars = [...text];
  // One dark column between characters; a space is a narrow gap.
  let x = 0;
  const placed = chars.map((ch) => {
    const at = x;
    x += ch === " " ? 2 : DOT_COLUMNS + 1;
    return { ch, at };
  });
  const cols = x - 1;
  return (
    <svg
      viewBox={`0 0 ${cols} ${DOT_ROWS}`}
      className={`block h-auto overflow-visible ${className}`}
      aria-hidden="true"
      data-text={text}
    >
      {/* The unlit panel is one shape: a page with hundreds of dots opens slower. */}
      <path
        d={placed.map(({ ch, at }) => (ch === " " ? "" : unlit(at))).join("")}
        fill="white"
        opacity={0.09}
      />
      {placed.map(({ ch, at }, i) =>
        ch === " "
          ? null
          : Array.from({ length: DOT_COLUMNS * DOT_ROWS }, (_, n) => {
              const cx = at + (n % DOT_COLUMNS) + 0.5;
              const cy = Math.floor(n / DOT_COLUMNS) + 0.5;
              const on = !dark && (GLYPHS[ch] ?? GLYPHS[" "]!)[n] === "#";
              const unit = ch === "h" || ch === "m";
              return (
                <Fragment key={`${i}-${n}`}>
                  {on && !unit ? (
                    <circle cx={cx} cy={cy} r={0.86} fill="currentColor" opacity={0.13} />
                  ) : null}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={0.43}
                    fill="currentColor"
                    fillOpacity={unit ? 0.62 : 1}
                    className="led-dot"
                    data-on={on}
                    style={
                      intro && on
                        ? {
                            animation: `fade-in 260ms ease-out ${180 + cx * 26 + cy * 12}ms backwards`,
                          }
                        : undefined
                    }
                  />
                </Fragment>
              );
            }),
      )}
    </svg>
  );
}

/** 残り beside the LED digits. */
export function Led({
  text,
  className,
  intro,
  dark,
}: {
  text: string;
  className: string;
  intro?: boolean;
  dark?: boolean;
}) {
  const tc = useTranslations("Common");
  return (
    <div className={`relative flex items-stretch gap-4 sm:gap-6 ${className}`}>
      {dark ? null : (
        <span className="pointer-events-none absolute -inset-x-8 -inset-y-20 -z-10 bg-[radial-gradient(closest-side,currentColor,transparent)] opacity-[0.17]" />
      )}
      <span
        lang="ja"
        className="self-center text-[2rem] leading-none font-bold tracking-[0.08em] text-white [writing-mode:vertical-rl] sm:text-[3.25rem]"
      >
        {tc("appNameJa")}
      </span>
      <DotDigits
        text={text}
        intro={intro}
        dark={dark}
        className="w-full max-w-[640px] min-w-0 flex-1"
      />
    </div>
  );
}
