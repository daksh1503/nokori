"use client";

import { useEffect, useRef, useState } from "react";

import { useScene, type Scene } from "@/components/town/scene";
import type { Frame, Grid, Stage } from "@/lib/pixel/stage";

/** Paints one picture of a scene; it remembers what moves between two pictures. */
export type Painter<View> = (frame: Frame, grid: Grid, view: View) => void;
export type SceneModule<View> = { makePainter: (stage: Stage) => Painter<View> };

/** So much further down the page a scene gets its drawings ready. */
const AHEAD = "600px";

/**
 * useScene() for a page that must be fast: the words are there at once, and the
 * drawings of a scene are loaded when it comes near the screen. `module` is null
 * until then. `load` is called once; `view` may read props and state freely.
 */
export function useLazyScene<View, Module>(
  load: () => Promise<Module & SceneModule<View>>,
  view: (grid: Grid, frame: Frame) => View,
  kind: "scene" | "map" = "scene",
): Scene & { module: Module | null } {
  const painter = useRef<Painter<View> | null>(null);
  const loader = useRef(load);
  const [module, setModule] = useState<Module | null>(null);
  const scene = useScene((frame, grid) => {
    const seen = view(grid, frame);
    painter.current?.(frame, grid, seen);
  }, kind);
  const { stage, canvasRef } = scene;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    let live = true;
    const prepare = async () => {
      const loaded = await loader.current();
      if (!live) return;
      painter.current = loaded.makePainter(stage);
      setModule(loaded);
      stage.redraw();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        void prepare();
      },
      { rootMargin: AHEAD },
    );
    observer.observe(canvas);
    return () => {
      live = false;
      painter.current = null;
      observer.disconnect();
    };
  }, [stage, canvasRef]);

  return { ...scene, module };
}

/** How far down the canvas an element begins, in dots. */
export function dotsDown(frame: Frame, grid: Grid, element: Element | null): number {
  if (!element) return 0;
  const from = frame.g.canvas.getBoundingClientRect().top;
  return Math.floor((element.getBoundingClientRect().top - from) / grid.unit);
}
