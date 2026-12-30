"use client";

import { useTranslations } from "next-intl";

import { addDays } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { glow, jobVars, pct } from "@/lib/track";

/*
 * Pictures for the landing page, in the app's own terms (SPEC §9.1): days as
 * strips of sky with sample shifts in them. All are hidden from assistive
 * tech; the words beside them say the same.
 */

const KONBINI = "#0F766E";
const RAMEN = "#C2410C";
/** Any Monday: only its weekday names are used. */
const MONDAY = "2026-12-28";

/** Minutes from midnight, and whose shift it is. */
type Bar = [from: number, to: number, color: string];

const PICTURES: Record<
  "any7" | "jobs" | "vacation",
  { days: (Bar | null)[]; from: number; hatch?: boolean; cap: "cap28" | "cap40" }
> = {
  // Thursday to Wednesday: a week that isn't a calendar week.
  any7: {
    from: 3,
    cap: "cap28",
    days: [
      [1020, 1320, KONBINI],
      null,
      [1080, 1320, KONBINI],
      [540, 780, KONBINI],
      [1020, 1260, KONBINI],
      null,
      [600, 960, KONBINI],
      [1080, 1380, KONBINI],
      null,
      [1020, 1320, KONBINI],
      null,
      [960, 1200, KONBINI],
    ],
  },
  jobs: {
    from: 0,
    cap: "cap28",
    days: [
      [1020, 1320, KONBINI],
      [1080, 1320, RAMEN],
      null,
      [540, 780, KONBINI],
      [1080, 1380, RAMEN],
      [600, 900, KONBINI],
      [1020, 1320, RAMEN],
    ],
  },
  vacation: {
    from: 0,
    cap: "cap40",
    hatch: true,
    days: [
      [540, 1020, KONBINI],
      [600, 1080, RAMEN],
      null,
      [540, 1020, KONBINI],
      [720, 1200, RAMEN],
      [600, 1080, KONBINI],
      null,
    ],
  },
};

/** One part of the 28-hour rule: the 7 days it counts, bracketed with their limit. */
export function RulePicture({ kind }: { kind: keyof typeof PICTURES }) {
  const t = useTranslations("Landing");
  const f = useFormat();
  const { days, from, hatch, cap } = PICTURES[kind];
  const n = days.length;
  return (
    <div
      aria-hidden="true"
      className="rounded-3xl bg-[linear-gradient(to_bottom,var(--pane-top),var(--pane-mid)_60%,var(--pane-low))] px-4 pt-5 pb-4 text-white forced-color-adjust-none sm:px-5"
    >
      <div className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {days.map((bar, i) => (
          <div
            key={i}
            className={`px-[3px] text-center ${i >= from && i < from + 7 ? "" : "opacity-40"}`}
          >
            <div className="relative h-32 overflow-hidden rounded-full bg-(image:--strip-y)">
              {hatch ? <span className="hatch-sky absolute inset-0" /> : null}
              {bar ? (
                <span
                  className="absolute inset-x-[12%] rounded-md"
                  style={{
                    top: pct(bar[0]),
                    height: pct(bar[1] - bar[0]),
                    background: glow(bar[2]),
                    boxShadow: `0 0 14px color-mix(in srgb, ${glow(bar[2])} 60%, transparent)`,
                  }}
                />
              ) : null}
            </div>
            <span className="mt-1.5 block text-xs font-medium">
              {f.date(addDays(MONDAY, i), "weekdayNarrow")}
            </span>
          </div>
        ))}
      </div>
      <div
        className="mt-1.5"
        style={{ width: `${(7 / n) * 100}%`, marginLeft: `${(from / n) * 100}%` }}
      >
        <span className="mx-[3px] block h-1.5 rounded-b-md border-x-2 border-b-2 border-deck-ok" />
        <span className="mt-1 block text-center text-2xl leading-8 font-extrabold tracking-tight text-deck-ok">
          {t(cap)}
        </span>
      </div>
    </div>
  );
}

const ROWS: { day: number; bars: [...Bar, "konbini" | "ramen"][] }[] = [
  { day: 4, bars: [[1020, 1320, KONBINI, "konbini"]] },
  {
    day: 5,
    bars: [
      [540, 780, KONBINI, "konbini"],
      [1080, 1320, RAMEN, "ramen"],
    ],
  },
  { day: 6, bars: [] },
  { day: 7, bars: [[960, 1260, RAMEN, "ramen"]] },
];

/** A few days as Home and the calendar show them. */
export function DayRows() {
  const t = useTranslations("Landing");
  const f = useFormat();
  return (
    <div aria-hidden="true" className="rounded-3xl bg-card p-4 shadow-card sm:p-6">
      <div className="grid gap-2.5">
        {ROWS.map(({ day, bars }) => {
          const date = addDays(MONDAY, day);
          return (
            <div key={day} className="flex items-center gap-3 sm:gap-4">
              <span className="w-9 shrink-0 text-sm leading-tight font-semibold">
                {f.date(date, "weekdayShort")}
                <span lang="ja" className="block text-xs font-normal text-muted">
                  {f.kanji(date)}
                </span>
              </span>
              <span className="relative h-14 min-w-0 flex-1 overflow-hidden rounded-xl bg-(image:--strip-x) forced-color-adjust-none">
                {bars.map(([from, to, color, name]) => (
                  <span
                    key={from}
                    className="shift-block @container absolute inset-y-1 flex items-center overflow-hidden rounded-lg px-3 text-sm font-semibold"
                    style={{ left: pct(from), width: pct(to - from), ...jobVars(color) }}
                  >
                    <span className="hidden truncate @[56px]:block">{t(name)}</span>
                  </span>
                ))}
                {bars.length ? null : (
                  <span className="absolute inset-0 grid place-items-center text-sm text-foreground/75">
                    {t("free")}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
