"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { statusText } from "@/components/status-word";
import { SceneBox } from "@/components/town/scene";
import { TownText } from "@/components/town/town-text";
import { useDoor } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import type { Meter } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useMovement } from "@/lib/movement";
import type { Grid } from "@/lib/pixel/stage";

import { oneLine } from "./one-line";
import { SAMPLE_DAYS, SAMPLE_JOBS, SAMPLE_WINDOWS, type SampleWindow } from "./sample";
import { glide, streetLayout, streetShift } from "./street-layout";
import type { StreetView } from "./street-scene";
import { useJobNames } from "./use-job-names";
import { dotsDown, useLazyScene } from "./use-lazy-scene";

const STEPS = SAMPLE_WINDOWS.length;
const STEP_MS = 1500;
/** The answer stays longer where the limit is broken. */
const OVER_MS = 3200;
/** While nobody looks the frame stands, and looks again after this time. */
const LOOK_AGAIN_MS = 500;
/** From the kerb down to the strip with the days, in dots. */
const STRIP_BELOW_KERB = 17;

/** In a day narrower than this, in CSS pixels, the number goes below the weekday. */
const TIGHT_DAY = 50;
/** The small keys beside the total, as high as it is. */
const KEY = "w-12 shrink-0 px-0!";
/** The windows with the three answers, to keep room for the longest. */
const ANSWERS = [0, 2, 3].map((i) => SAMPLE_WINDOWS[i]!.window);

const loadStreet = () => import("./street-scene");

/** Moves the frame on by itself until somebody takes it over or stops it. */
function useWalk(streetRef: RefObject<HTMLElement | null>) {
  const { moving, reduced, setMoving } = useMovement();
  const [step, setStep] = useState(0);
  const [stopped, setStopped] = useState(false);
  const walking = moving && !stopped;
  const over = SAMPLE_WINDOWS[step]!.window.status === "over";

  useEffect(() => {
    if (!walking) return;
    const isSeen = () =>
      !document.hidden && (streetRef.current?.getBoundingClientRect().bottom ?? 1) >= 0;
    const walkOn = () => {
      if (isSeen()) setStep((s) => (s + 1) % STEPS);
      else timer = setTimeout(walkOn, LOOK_AGAIN_MS);
    };
    let timer = setTimeout(walkOn, over ? OVER_MS : STEP_MS);
    return () => clearTimeout(timer);
  }, [walking, step, over, streetRef]);

  return {
    step,
    walking,
    /** With less movement asked for by the device there is nothing to start. */
    canWalk: !reduced,
    go: (by: 1 | -1) => {
      setStopped(true);
      setStep((s) => (s + by + STEPS) % STEPS);
    },
    toggle: () => {
      setStopped(walking);
      if (!walking) setMoving(true);
    },
  };
}

/**
 * The first screen: the name, what Nokori is, and the rule as a picture that
 * walks by itself or by hand. `children` is the text box: below the street on
 * phones, in the sky beside the title on wide screens.
 */
export function Street({ title, children }: { title: ReactNode; children: ReactNode }) {
  const t = useTranslations("Landing");
  const streetRef = useRef<HTMLElement>(null);
  const walk = useWalk(streetRef);
  const jobs = useJobNames();
  const current = SAMPLE_WINDOWS[walk.step]!;
  const groundRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLOListElement>(null);
  const at = useRef(0);

  const scene = useLazyScene(loadStreet, (grid, frame): StreetView => {
    at.current = glide(at.current, walk.step, frame.dt, frame.still);
    const layout = streetLayout(grid, SAMPLE_DAYS.length);
    if (stripRef.current) {
      const x = (layout.left - streetShift(layout, at.current)) * grid.unit;
      stripRef.current.style.transform = `translateX(${x}px)`;
    }
    return {
      days: SAMPLE_DAYS.map(({ job }) => ({
        shop: job && { color: SAMPLE_JOBS[job].color, letter: jobs[job].charAt(0).toUpperCase() },
      })),
      at: at.current,
      walking: at.current !== walk.step,
      status: current.window.status,
      ground: dotsDown(frame, grid, groundRef.current) - STRIP_BELOW_KERB,
      sky: dotsDown(frame, grid, streetRef.current),
      stopped: !walk.walking,
    };
  });
  const { grid, stage } = scene;
  useDoor(!!stage, {});

  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className="flex min-h-svh flex-col pb-[var(--u)] min-[1000px]:grid min-[1000px]:grid-cols-[minmax(0,1fr)_auto] min-[1000px]:grid-rows-[auto_1fr]"
    >
      {title}
      <div className="order-last mx-auto mt-1 w-[calc(100%-16px)] max-w-[34rem] min-[1000px]:order-none min-[1000px]:mt-[calc(var(--u)*7)] min-[1000px]:mr-[calc(var(--u)*8)] min-[1000px]:w-[max(26rem,calc(var(--u)*110))]">
        {children}
      </div>
      <section
        ref={streetRef}
        aria-labelledby="street-title"
        className="flex flex-1 flex-col justify-end min-[1000px]:col-span-2"
      >
        <h2 id="street-title" className="sr-only">
          {t("streetTitle")}
        </h2>
        {/* The room for the drawing: the frame, and the futon on top of it. */}
        <div
          className="h-[calc(var(--u)*108)] min-[1000px]:h-[calc(var(--u)*116)]"
          aria-hidden="true"
        />
        <div ref={groundRef} className="overflow-hidden">
          <DayStrip ref={stripRef} key={grid ? "street" : "words"} grid={grid} window={current} />
        </div>
        <div className="mx-auto mt-[calc(var(--u)*2)] flex w-full max-w-[34rem] items-stretch justify-center gap-1 px-2">
          {walk.canWalk ? (
            <Button
              variant="secondary"
              className={KEY}
              aria-label={walk.walking ? t("stop") : t("play")}
              onClick={walk.toggle}
            >
              <PixelIcon name={walk.walking ? "pause" : "play"} />
            </Button>
          ) : null}
          <Button
            variant="secondary"
            className={KEY}
            aria-label={t("dayBack")}
            onClick={() => walk.go(-1)}
          >
            <PixelIcon name="left" />
          </Button>
          <Total window={current} live={!walk.walking} />
          <Button
            variant="secondary"
            className={KEY}
            aria-label={t("dayOn")}
            onClick={() => walk.go(1)}
          >
            <PixelIcon name="right" />
          </Button>
        </div>
      </section>
    </SceneBox>
  );
}

/** What the rules engine says about the 7 days in the frame. */
function Total({ window, live }: { window: SampleWindow; live: boolean }) {
  const t = useTranslations("Landing");
  const ts = useTranslations("Status");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const { status, usedMinutes, capMinutes } = window.window;
  const word = (m: Meter) =>
    m.status === "over" ? tf("over", { time: f.duration(m.remainingMinutes) }) : ts(m.status);
  return (
    <div
      className="plate flex min-w-0 flex-1 flex-col items-center justify-center text-center"
      aria-live={live ? "polite" : "off"}
    >
      {/* All three answers lie on each other, so nothing below moves when one is longer. */}
      <span className="grid">
        {ANSWERS.map((m) => (
          <TownText
            key={m.status}
            className={`col-start-1 row-start-1 self-center ${m.status === status ? statusText[status] : "invisible"}`}
          >
            {word(m.status === status ? window.window : m)}
          </TownText>
        ))}
      </span>
      <span className="font-bold text-balance">
        {t("total", {
          range: oneLine(f.range(window.windowStart, window.date)),
          used: f.duration(usedMinutes),
          cap: f.duration(capMinutes),
        })}
      </span>
    </div>
  );
}

/**
 * The days under the street with the hours worked on each. Until the picture is
 * measured, and in tests, only the 7 days of the frame, side by side.
 */
function DayStrip({
  ref,
  grid,
  window,
}: {
  ref: React.Ref<HTMLOListElement>;
  grid: Grid | null;
  window: SampleWindow;
}) {
  const f = useFormat();
  const jobs = useJobNames();
  const cell = grid ? streetLayout(grid, SAMPLE_DAYS.length).cell : null;
  const isTight = !!grid && !!cell && cell * grid.unit < TIGHT_DAY;
  const inFrame = (date: string) => date >= window.windowStart && date <= window.date;
  const days = grid ? SAMPLE_DAYS : SAMPLE_DAYS.filter((d) => inFrame(d.date));
  return (
    <ol
      ref={ref}
      className={`flex ${grid ? "w-max" : "mx-auto max-w-[34rem]"} border-y-[length:var(--u)] border-line bg-paper text-ink`}
    >
      {days.map((d) => (
        <li
          key={d.date}
          style={cell ? { width: `calc(var(--u) * ${cell})` } : undefined}
          className={`flex flex-col items-center border-line py-0.5 text-label leading-tight not-first:border-l-2 ${cell ? "" : "flex-1"} ${inFrame(d.date) ? "" : "text-soft"}`}
        >
          <span className="text-center">
            <span className={isTight ? "block" : ""}>{f.date(d.date, "weekdayShort")}</span>{" "}
            {Number(d.date.slice(8))}
          </span>
          <span className="text-tight font-bold">{f.duration(d.minutes)}</span>
          {d.job ? <span className="sr-only">{jobs[d.job]}</span> : null}
        </li>
      ))}
    </ol>
  );
}
