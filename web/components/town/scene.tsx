"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type RefObject,
} from "react";

import { canMove, useMovement, useNight } from "@/lib/movement";
import { measureGrid, Stage, type Frame, type Grid } from "@/lib/pixel/stage";

import { watchCover } from "./cover";

/*
 * A drawn scene behind real HTML. useScene() makes the stage (lib/pixel/stage.ts)
 * and keeps it in step with the size of the box, day and night, and the movement
 * setting; <SceneBox> is the box. Sizes and places in the HTML are written in
 * dots: calc(var(--u) * n).
 */

export type Scene = {
  boxRef: RefObject<HTMLDivElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** Null until the box is measured, and always in tests without a layout. */
  grid: Grid | null;
  stage: Stage | null;
};

type Made = { grid: Grid; stage: Stage };

/** Long enough for the next picture. */
const AWAKE_MS = 50;

const sameGrid = (a: Grid, b: Grid) =>
  a.unit === b.unit && a.width === b.width && a.height === b.height && a.wide === b.wide;

/** The size of a dot for this box. It comes from the screen, not from how long the text is. */
function measure(box: HTMLElement, kind: "scene" | "map") {
  const { clientWidth, clientHeight } = box;
  if (!clientWidth || !clientHeight) return null;
  const screen = box.querySelector<HTMLElement>("[data-screen-height]")?.offsetHeight;
  return measureGrid(clientWidth, screen || clientHeight, kind, window.devicePixelRatio);
}

/**
 * `draw` paints one picture. It may read props and state freely: it is always
 * the newest one. "map" uses the finer grid of the calendar on phones.
 */
export function useScene(
  draw: (frame: Frame, grid: Grid) => void,
  kind: "scene" | "map" = "scene",
): Scene {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [made, setMade] = useState<Made | null>(null);
  const { moving } = useMovement();
  const night = useNight();
  const onDraw = useEffectEvent(draw);

  // Before the first paint, so that nothing written in dots jumps afterwards.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const size = box && measure(box, kind);
    if (size) box.style.setProperty("--u", `${size.unit}px`);
  }, [kind]);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas || typeof ResizeObserver === "undefined") return;
    let now: Made | null = null;
    const observer = new ResizeObserver(() => {
      const size = measure(box, kind);
      if (!size) return;
      const { unit, wide } = size;
      const grid: Grid = {
        unit,
        wide,
        width: Math.ceil(box.clientWidth / unit),
        height: Math.ceil(box.clientHeight / unit),
      };
      if (now && sameGrid(now.grid, grid)) return;
      box.style.setProperty("--u", `${unit}px`);
      if (now) {
        now = { grid, stage: now.stage };
        now.stage.resize(grid);
      } else {
        const stage = new Stage({
          canvas,
          size: grid,
          draw: (frame) => {
            // One last frame can come after the page has left; its boxes have no size any more.
            if (now && canvas.isConnected) onDraw(frame, now.grid);
          },
          dark: document.documentElement.dataset.theme === "dark",
          still: !canMove(),
        });
        now = { grid, stage };
        stage.start();
      }
      setMade(now);
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      now?.stage.destroy();
      setMade(null);
    };
  }, [kind]);

  const stage = made?.stage ?? null;
  useEffect(() => {
    void stage?.turn(night);
  }, [stage, night]);
  useEffect(() => {
    stage?.setStill(!moving);
  }, [stage, moving]);
  useEffect(() => {
    if (!stage) return;
    const skip = () => stage.skip();
    window.addEventListener("pointerdown", skip, true);
    window.addEventListener("keydown", skip, true);
    return () => {
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("keydown", skip, true);
    };
  }, [stage]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (stage && canvas) return watchCover(canvas, (covered) => stage.setCovered(covered));
  }, [stage]);
  // Every render may have changed the picture. Without movement there is no loop: it is
  // drawn here. With it, the loop is woken, so that the answer to a press is not late.
  useEffect(() => {
    if (stage?.still) stage.redraw();
    else stage?.stir(AWAKE_MS);
  });

  return { boxRef, canvasRef, grid: made?.grid ?? null, stage };
}

/** The box a scene is drawn in. What stands in it lies in front of the drawing. */
export function SceneBox({
  boxRef,
  canvasRef,
  className = "",
  children,
  ...rest
}: ComponentPropsWithoutRef<"div"> & Pick<Scene, "boxRef" | "canvasRef">) {
  return (
    <div ref={boxRef} className={`relative isolate overflow-hidden ${className}`} {...rest}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 -z-10"
      />
      <span
        data-screen-height
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 h-svh w-0"
      />
      {children}
    </div>
  );
}
