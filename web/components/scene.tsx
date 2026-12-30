"use client";

import { Pause, Play } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import type { Status } from "@/lib/api";
import { SAMPLE, SAMPLE_JOBS } from "@/lib/landing-sample";
import { getPreference, removePreference, setPreference } from "@/lib/storage";
import { glow } from "@/lib/track";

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

const introPlayed = new Set<string>(); // once per page load; never stored

/**
 * Whether to play a screen's one-time entrance (the digits lighting up, the lens rolling):
 * only the first time it mounts in this page load, and never when less
 * motion is requested. Home is opened many times a day, so it stays still
 * after the first visit. The landing page has its own, so arriving through it
 * doesn't use up Home's.
 */
export function useIntro(scene: "app" | "landing" = "app"): boolean {
  const reduced = useReducedMotion();
  const [first] = useState(() => !introPlayed.has(scene));
  useEffect(() => {
    introPlayed.add(scene);
  }, [scene]);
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

const DAYS = SAMPLE.length;
const FIRST_MONDAY = Date.UTC(2026, 11, 14, 3); // noon in Tokyo
const SPAN = "(7 * var(--step) - var(--gap))"; // width of 7 days

/**
 * The landing page's window, one day further every tick. Three copies of the
 * 4 weeks sit side by side so both edges are always filled. After a full lap
 * the ribbon has moved exactly one copy, so it jumps back by one copy without
 * a transition: it looks the same.
 */
export function useRolling(paused: boolean) {
  const reduced = useReducedMotion();
  const still = paused || reduced;
  const tick = useTicker(!still, 2200);
  const [snappedAt, setSnappedAt] = useState(-1);
  /** The sample day the window starts on. */
  const day = tick % DAYS;
  const atSeam = tick > 0 && day === 0;
  const snapped = snappedAt === tick;
  return {
    day,
    pos: atSeam && !snapped ? 2 * DAYS : DAYS + day,
    glides: !still && !snapped,
    arrived: () => {
      if (atSeam) setSnappedAt(tick);
    },
  };
}

const INK: Record<Status, string> = {
  ok: "rgb(255 255 255 / 0.9)",
  caution: "var(--deck-caution)",
  over: "var(--deck-over)",
};

/** Sample days sliding under a fixed 7-day window, drawn like Home's. */
export function RollingWindow({
  pos,
  glides,
  arrived,
  status,
}: ReturnType<typeof useRolling> & { status: Status }) {
  const format = useFormatter();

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
          <div key={i} className="flex w-(--col) shrink-0 flex-col items-center gap-2">
            <div className="relative h-(--sky-h) w-full overflow-hidden rounded-full bg-(image:--strip-y)">
              {SAMPLE[d]!.map((p) => {
                const light = glow(SAMPLE_JOBS[p.j]);
                return (
                  <span
                    key={p.s}
                    className="absolute inset-x-[12%] rounded-lg"
                    style={{
                      top: `${(p.s / 24) * 100}%`,
                      height: `${((p.e - p.s) / 24) * 100}%`,
                      background: light,
                      boxShadow: `0 0 16px color-mix(in srgb, ${light} 60%, transparent)`,
                    }}
                  />
                );
              })}
            </div>
            <span className="text-xs font-semibold text-white">{weekdays[d % 7]}</span>
          </div>
        );
      }),
    [weekdays],
  );

  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden pt-5 pb-3 forced-color-adjust-none [--col:30px] [--edge:calc((7*var(--step)-var(--gap))/2+12px)] [--gap:10px] [--sky-h:168px] [--step:calc(var(--col)+var(--gap))] sm:[--col:44px] sm:[--gap:12px] sm:[--sky-h:192px] lg:[--col:54px] lg:[--gap:14px]"
    >
      {/* Everything outside the window steps back into the sky. */}
      <div className="[mask-image:linear-gradient(to_right,transparent,rgb(0_0_0/0.42)_14%,rgb(0_0_0/0.42)_calc(50%-var(--edge)),black_calc(50%-var(--edge)),black_calc(50%+var(--edge)),rgb(0_0_0/0.42)_calc(50%+var(--edge)),rgb(0_0_0/0.42)_86%,transparent)]">
        <div
          data-pos={pos}
          className="flex gap-(--gap) will-change-transform"
          style={{
            marginLeft: `calc(50% - ${SPAN} / 2)`,
            transform: `translateX(calc(var(--step) * ${-pos}))`,
            transition: glides ? `transform 900ms ${EASE_OUT}` : "none",
          }}
          onTransitionEnd={arrived}
        >
          {columns}
        </div>
      </div>
      <div
        className="absolute top-2 bottom-1 left-1/2 -translate-x-1/2 rounded-2xl border-2 bg-white/[0.07] shadow-[0_0_0_1px_rgb(5_9_22/0.35),0_12px_40px_-8px_rgb(0_0_0/0.45),inset_0_1px_0_rgb(255_255_255/0.35)] transition-[border-color] duration-500"
        style={{ width: `calc(${SPAN} + 24px)`, borderColor: INK[status] }}
      />
    </div>
  );
}
