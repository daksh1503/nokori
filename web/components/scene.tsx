"use client";

import { Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useSyncExternalStore } from "react";

import { getPreference, removePreference, setPreference } from "@/lib/storage";

/*
 * Decorative Tokyo scenes drawn in SVG: a day scene for the landing page and
 * a night strip for the Home departure board. All motion is CSS, defined in
 * globals.css under prefers-reduced-motion: no-preference, so people who ask
 * for less motion get a still picture. Anything that keeps moving has a
 * pause button (WCAG 2.2.2), remembered as an allowlisted UI preference.
 */

const EVENT = "nokori:scene-motion";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Whether the scenes are paused, shared by every scene on the page. */
export function useSceneMotion(): [paused: boolean, toggle: () => void] {
  const paused = useSyncExternalStore(
    subscribe,
    () => getPreference("sceneMotion") === "paused",
    () => false,
  );
  const toggle = useCallback(() => {
    if (paused) removePreference("sceneMotion");
    else setPreference("sceneMotion", "paused");
    window.dispatchEvent(new Event(EVENT));
  }, [paused]);
  return [paused, toggle];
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

/** Small deterministic random numbers, so the skyline is the same on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

type Block = { x: number; w: number; h: number; windows: boolean };

function skyline(seed: number, from: number, to: number, minH: number, maxH: number): Block[] {
  const rand = seeded(seed);
  const out: Block[] = [];
  let x = from;
  while (x < to) {
    const w = 26 + Math.round(rand() * 46);
    out.push({ x, w, h: minH + Math.round(rand() * (maxH - minH)), windows: rand() > 0.35 });
    x += w + Math.round(rand() * 6);
  }
  return out;
}

const far = skyline(7, -20, 1460, 50, 140);
const near = skyline(19, -20, 1460, 30, 100);

/** One carriage: body, line-colour stripe and windows. `nose` rounds the front. */
function Carriage({ x, nose = false }: { x: number; nose?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path
        d={
          nose
            ? "M0 8 Q0 0 8 0 H196 Q226 0 230 30 V44 H0 Z"
            : "M0 8 Q0 0 8 0 H222 Q230 0 230 8 V44 H0 Z"
        }
        fill="var(--scene-train)"
      />
      <rect y="26" width="230" height="7" fill="var(--accent)" />
      {Array.from({ length: 6 }, (_, i) => (
        <rect
          key={i}
          x={14 + i * 31}
          y="8"
          width="22"
          height="13"
          rx="3"
          fill="var(--scene-train-window)"
        />
      ))}
      {nose ? (
        <path d="M200 8 H214 Q222 10 224 22 H200 Z" fill="var(--scene-train-window)" />
      ) : null}
      <circle cx="40" cy="46" r="5" fill="var(--scene-track)" />
      <circle cx="190" cy="46" r="5" fill="var(--scene-track)" />
    </g>
  );
}

function Bird({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        className="scene-bird"
        d="M0 0 Q6 -7 12 0 Q18 -7 24 0"
        fill="none"
        stroke="var(--scene-bird)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </g>
  );
}

/** The landing page's day scene: Mt Fuji, a tower, the city and a train on an elevated line. */
export function TokyoScene({ paused, className = "" }: { paused: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 520"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      className={`${paused ? "scene-paused" : ""} ${className}`}
    >
      <defs>
        <linearGradient id="scene-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--scene-haze)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--scene-haze)" stopOpacity="1" />
        </linearGradient>
      </defs>
      <rect x="-20" y="180" width="1480" height="270" fill="url(#scene-haze)" />
      <g className="scene-cloud">
        <ellipse cx="300" cy="300" rx="90" ry="12" fill="var(--scene-cloud)" />
        <ellipse cx="360" cy="288" rx="56" ry="10" fill="var(--scene-cloud)" />
        <ellipse cx="880" cy="96" rx="110" ry="14" fill="var(--scene-cloud)" />
      </g>
      <circle cx="1060" cy="230" r="140" fill="var(--scene-sun)" />
      <g className="scene-cloud scene-cloud-slow">
        <ellipse cx="1010" cy="250" rx="160" ry="10" fill="var(--scene-cloud)" />
        <ellipse cx="1150" cy="280" rx="90" ry="8" fill="var(--scene-cloud)" />
      </g>
      <g className="scene-flock">
        <Bird x={520} y={120} />
        <Bird x={556} y={104} s={0.8} />
        <Bird x={590} y={128} s={0.7} />
      </g>
      {/* Mt Fuji */}
      <path d="M470 420 L760 228 L1050 420 Z" fill="var(--scene-mtn)" />
      <path
        d="M712 260 L760 228 L808 260 L792 272 L776 262 L760 276 L744 262 L728 272 Z"
        fill="var(--scene-snow)"
      />
      {/* A tall broadcast tower */}
      <path d="M1176 430 L1186 92 L1190 92 L1200 430 Z" fill="var(--scene-near)" />
      <rect x="1170" y="214" width="36" height="14" rx="4" fill="var(--scene-near)" />
      <rect x="1176" y="160" width="24" height="9" rx="3" fill="var(--scene-near)" />
      <rect x="1187" y="56" width="2" height="38" fill="var(--scene-near)" />
      {/* City: a lighter far row, then a nearer row with windows */}
      {far.map((b) => (
        <rect
          key={`f${b.x}`}
          x={b.x}
          y={430 - b.h}
          width={b.w}
          height={b.h}
          fill="var(--scene-far)"
        />
      ))}
      {near.map((b, i) => (
        <g key={`n${b.x}`}>
          <rect
            x={b.x}
            y={448 - b.h}
            width={b.w}
            height={b.h}
            fill={`var(--scene-near${["", "-2", "-3", "", "-2"][i % 5]})`}
          />
          {i % 4 === 1 ? (
            <rect
              x={b.x + b.w / 2 - 1}
              y={448 - b.h - 14}
              width="2"
              height="14"
              fill="var(--scene-near)"
            />
          ) : null}
          {b.windows
            ? Array.from({ length: Math.floor((b.h - 14) / 16) }, (_, r) =>
                Array.from({ length: Math.floor((b.w - 8) / 12) }, (_, c) => (
                  <rect
                    key={`${r}-${c}`}
                    x={b.x + 6 + c * 12}
                    y={448 - b.h + 8 + r * 16}
                    width="6"
                    height="7"
                    fill="var(--scene-window)"
                  />
                )),
              )
            : null}
        </g>
      ))}
      {/* Overhead wires */}
      <g stroke="var(--scene-track)" strokeWidth="2">
        <line x1="150" y1="300" x2="150" y2="520" />
        <line x1="1330" y1="290" x2="1330" y2="520" />
        <line x1="136" y1="312" x2="164" y2="312" />
        <line x1="1316" y1="302" x2="1344" y2="302" />
      </g>
      <path
        d="M-20 330 Q140 352 150 312 Q740 372 1330 302 Q1400 320 1460 310"
        fill="none"
        stroke="var(--scene-track)"
        strokeWidth="1.2"
        opacity="0.7"
      />
      {/* Elevated track and the train */}
      <g className="scene-train">
        <g transform="translate(620 404)">
          <Carriage x={0} />
          <Carriage x={238} />
          <Carriage x={476} nose />
        </g>
      </g>
      <rect x="-20" y="452" width="1480" height="12" fill="var(--scene-track)" />
      {Array.from({ length: 12 }, (_, i) => (
        <rect
          key={i}
          x={40 + i * 130}
          y="464"
          width="14"
          height="60"
          fill="var(--scene-track)"
          opacity="0.85"
        />
      ))}
      {/* Trees along the bottom */}
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse
          key={i}
          cx={i * 96 + (i % 2 ? 30 : 0)}
          cy={500 + (i % 3) * 8}
          rx={70 + (i % 4) * 10}
          ry={34}
          fill={i % 2 ? "var(--scene-tree)" : "var(--scene-tree-2)"}
        />
      ))}
    </svg>
  );
}

/** The night strip along the bottom of the Home departure board. */
export function NightLine({ paused, className = "" }: { paused: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 900 110"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      className={`${paused ? "scene-paused" : ""} ${className}`}
    >
      {skyline(31, -10, 910, 18, 64).map((b) => (
        <g key={b.x}>
          <rect x={b.x} y={84 - b.h} width={b.w} height={b.h} fill="var(--board-chip)" />
          {b.windows
            ? Array.from({ length: Math.floor((b.h - 8) / 12) }, (_, r) =>
                Array.from({ length: Math.floor((b.w - 6) / 10) }, (_, c) =>
                  (r * 7 + c * 3 + b.x) % 5 === 0 ? (
                    <rect
                      key={`${r}-${c}`}
                      x={b.x + 5 + c * 10}
                      y={84 - b.h + 6 + r * 12}
                      width="4"
                      height="5"
                      fill="var(--board-caution)"
                      opacity="0.55"
                    />
                  ) : null,
                ),
              )
            : null}
        </g>
      ))}
      <g className="scene-night-train">
        <g transform="translate(560 72)">
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${i * 104} 0)`}>
              <rect width="100" height="18" rx={i === 2 ? 9 : 4} fill="var(--board-muted)" />
              <rect y="11" width="100" height="3" fill="var(--accent)" />
              {[0, 1, 2, 3, 4].map((w) => (
                <rect
                  key={w}
                  x={8 + w * 18}
                  y="3"
                  width="11"
                  height="6"
                  rx="1.5"
                  fill="var(--board-caution)"
                />
              ))}
            </g>
          ))}
        </g>
      </g>
      <rect x="-10" y="90" width="920" height="4" fill="var(--board-chip)" />
    </svg>
  );
}
