"use client";

import { Pause, Play } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { getPreference, removePreference, setPreference } from "@/lib/storage";

/*
 * The rolling window, drawn (SPEC §9.1). Every day is a small sky from
 * midnight (top) to midnight (bottom); shifts glow across it in their job
 * colours; a 7-day window rolls forward one day at a time, because the law
 * counts any 7 days in a row. Shown on the landing page with sample shifts.
 *
 * It is decoration (aria-hidden): the words beside it say the same thing. It
 * moves only without prefers-reduced-motion, and the pause button is
 * remembered as the allowlisted `sceneMotion` preference. This file also has
 * the motion helpers Home's one-time entrance uses (useIntro).
 */

const MOTION_EVENT = "nokori:scene-motion";
const REDUCE = "(prefers-reduced-motion: reduce)";
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

function subscribeMotion(onChange: () => void) {
  window.addEventListener(MOTION_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MOTION_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Whether the scenes are paused, shared by every scene on the page. */
export function useSceneMotion(): [paused: boolean, toggle: () => void] {
  const paused = useSyncExternalStore(
    subscribeMotion,
    () => getPreference("sceneMotion") === "paused",
    () => false,
  );
  const toggle = useCallback(() => {
    if (paused) removePreference("sceneMotion");
    else setPreference("sceneMotion", "paused");
    window.dispatchEvent(new Event(MOTION_EVENT));
  }, [paused]);
  return [paused, toggle];
}

function subscribeReduced(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** The operating-system request for less motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => typeof window.matchMedia === "function" && window.matchMedia(REDUCE).matches,
    () => false,
  );
}

let introPlayed = false; // once per page load; never stored

/**
 * Whether to play a screen's one-time entrance (the digits lighting up, the lens rolling):
 * only the first time it mounts in this page load, and never when less
 * motion is requested. Home is opened many times a day, so it stays still
 * after the first visit.
 */
export function useIntro(): boolean {
  const reduced = useReducedMotion();
  const [first] = useState(() => !introPlayed);
  useEffect(() => {
    introPlayed = true;
  }, []);
  return first && !reduced;
}

/** Counts up once per `ms` while `active` and the tab is visible. */
function useTicker(active: boolean, ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setN((x) => x + 1);
    }, ms);
    return () => window.clearInterval(id);
  }, [active, ms]);
  return n;
}

export function SceneMotionToggle({
  paused,
  onToggle,
  className = "",
}: {
  paused: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const t = useTranslations("Scene");
  const reduced = useReducedMotion();
  if (reduced) return null; // nothing moves, so there is nothing to pause
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      aria-label={paused ? t("play") : t("pause")}
      className={`grid size-11 place-items-center rounded-full transition-colors ${className}`}
    >
      {paused ? (
        <Play className="size-4" aria-hidden="true" />
      ) : (
        <Pause className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}

/** A day's sky from midnight to midnight: night, dawn, day, dusk, night. */
const SKY =
  "linear-gradient(to bottom, var(--sky-night) 0%, var(--sky-night) 20%, var(--sky-dawn) 27%, var(--sky-day) 38%, var(--sky-day) 66%, var(--sky-dusk) 77%, var(--sky-night) 86%, var(--sky-night) 100%)";

const JOBS = ["var(--job-a)", "var(--job-b)", "var(--job-c)"] as const;

type Piece = { s: number; e: number; j: 0 | 1 | 2 };

/**
 * Sample shifts for the landing page: 4 weeks from a Monday, three jobs,
 * hours as decimals. A shift past midnight is two pieces, the second on the
 * next day.
 */
const SAMPLE: Piece[][] = [
  [{ s: 17, e: 22, j: 0 }],
  [],
  [{ s: 18, e: 22, j: 1 }],
  [
    { s: 9, e: 13, j: 0 },
    { s: 18, e: 22, j: 1 },
  ],
  [],
  [{ s: 20, e: 24, j: 1 }],
  [
    { s: 0, e: 1.5, j: 1 },
    { s: 10, e: 15, j: 0 },
  ],
  [{ s: 16, e: 18, j: 2 }],
  [{ s: 17, e: 22, j: 0 }],
  [],
  [{ s: 18, e: 23, j: 1 }],
  [{ s: 6, e: 10, j: 0 }],
  [{ s: 10, e: 16, j: 0 }],
  [],
  [],
  [{ s: 18, e: 22, j: 1 }],
  [{ s: 16, e: 18, j: 2 }],
  [{ s: 17, e: 22, j: 0 }],
  [{ s: 21, e: 24, j: 1 }],
  [
    { s: 0, e: 2, j: 1 },
    { s: 12, e: 16, j: 2 },
  ],
  [{ s: 9, e: 14, j: 0 }],
  [{ s: 17, e: 21, j: 0 }],
  [],
  [{ s: 18, e: 22, j: 1 }],
  [{ s: 15, e: 17, j: 2 }],
  [{ s: 17, e: 22, j: 0 }],
  [{ s: 11, e: 17, j: 1 }],
  [],
];
const DAYS = SAMPLE.length;
const FIRST_MONDAY = Date.UTC(2026, 11, 14, 3); // noon in Tokyo
const SPAN = "(7 * var(--step) - var(--gap))"; // width of 7 days

/**
 * The landing page's ribbon: sample days slide one day at a time under a
 * fixed 7-day window. Three copies of the 4 weeks sit side by side so both
 * edges are always filled. After a full lap the ribbon has moved exactly one
 * copy, so it jumps back by one copy without a transition: it looks the same.
 */
export function RollingWindow({ paused }: { paused: boolean }) {
  const t = useTranslations("Landing");
  const format = useFormatter();
  const reduced = useReducedMotion();
  const still = paused || reduced;
  const tick = useTicker(!still, 2200);
  const [snappedAt, setSnappedAt] = useState(-1);

  const lap = tick % DAYS;
  const atSeam = tick > 0 && lap === 0;
  const snapped = snappedAt === tick;
  const pos = atSeam && !snapped ? 2 * DAYS : DAYS + lap;

  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        format.dateTime(new Date(FIRST_MONDAY + i * 86_400_000), { weekday: "narrow" }),
      ),
    [format],
  );

  const columns = useMemo(
    () =>
      Array.from({ length: DAYS * 3 }, (_, i) => {
        const d = i % DAYS;
        return (
          <div key={i} className="flex w-(--col) shrink-0 flex-col items-center gap-2.5">
            <div
              className="relative h-(--sky-h) w-full overflow-hidden rounded-full shadow-[inset_0_0_0_1px_var(--sky-edge)]"
              style={{ background: SKY }}
            >
              {SAMPLE[d]!.map((p) => (
                <span
                  key={p.s}
                  className="absolute inset-x-[20%] rounded-full"
                  style={{
                    top: `${(p.s / 24) * 100}%`,
                    height: `${((p.e - p.s) / 24) * 100}%`,
                    background: JOBS[p.j],
                    boxShadow: `0 0 16px color-mix(in srgb, ${JOBS[p.j]} 60%, transparent)`,
                  }}
                />
              ))}
            </div>
            <span className="text-xs font-semibold text-muted">{weekdays[d % 7]}</span>
          </div>
        );
      }),
    [weekdays],
  );

  const dim = { width: `calc(50% - ${SPAN} / 2 - 12px)` };

  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_3%,black_97%,transparent)] pt-8 pb-5 [--col:30px] [--gap:10px] [--sky-h:184px] [--step:calc(var(--col)+var(--gap))] sm:[mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)] sm:[--col:40px] sm:[--gap:12px] sm:[--sky-h:232px] lg:[--col:44px] lg:[--gap:14px] lg:[--sky-h:256px]"
    >
      <div
        data-pos={pos}
        className="flex gap-(--gap) will-change-transform"
        style={{
          marginLeft: `calc(50% - ${SPAN} / 2)`,
          transform: `translateX(calc(var(--step) * ${-pos}))`,
          transition: still || snapped ? "none" : `transform 900ms ${EASE_OUT}`,
        }}
        onTransitionEnd={() => {
          if (atSeam) setSnappedAt(tick);
        }}
      >
        {columns}
      </div>
      {/* Everything outside the window fades back. */}
      <div className="absolute inset-y-0 left-0 bg-card/60" style={dim} />
      <div className="absolute inset-y-0 right-0 bg-card/60" style={dim} />
      <div
        className="absolute top-4 bottom-1.5 left-1/2 -translate-x-1/2 rounded-[30px] border-[2.5px] border-foreground shadow-[0_28px_60px_-30px_rgb(16_18_20/0.45)]"
        style={{ width: `calc(${SPAN} + 24px)` }}
      >
        <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-foreground px-3 py-1 text-xs font-bold whitespace-nowrap text-background">
          {t("windowTag")}
        </span>
      </div>
    </div>
  );
}
