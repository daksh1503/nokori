"use client";

import { useRef, type ReactNode } from "react";

import { SceneBox, useScene } from "@/components/town/scene";
import { useDoor } from "@/components/town/town";
import { TownText } from "@/components/town/town-text";
import { Panel, Plate } from "@/components/ui/panel";

import { drawDarkStreet } from "./dark-street-scene";

/** Gap between the text box and the edge of the window, in CSS pixels. */
const EDGE = 8;

/**
 * A whole screen for when there is nothing to show: no connection, no answer,
 * no such page. The words say what happened; the text box holds the way out.
 */
export function DarkStreet({
  title,
  what,
  alert = false,
  children,
}: {
  title: string;
  what: string;
  /** Read out at once, because it replaces something. */
  alert?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const scene = useScene((frame, grid) => {
    const box = (panel.current?.offsetHeight ?? 0) + EDGE;
    drawDarkStreet(frame, grid, grid.height - Math.ceil(box / grid.unit));
  });
  useDoor(!!scene.stage, {});
  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className="flex min-h-svh flex-1 flex-col"
    >
      <div role={alert ? "alert" : undefined} className="flex flex-col items-start gap-2 p-3">
        {/* always night here, so the letters are light in both themes */}
        <TownText
          as="h1"
          size={scene.grid?.wide ? "biggest" : "big"}
          className="text-balance text-paper rim [--rim:var(--line)] dark:text-ink"
        >
          {title}
        </TownText>
        <Plate className="font-bold">{what}</Plate>
      </div>
      {/* the street shows through here */}
      <div className="min-h-[calc(var(--u)*76)] flex-1" />
      <div ref={panel} className="mx-2 mb-2 flex justify-center">
        <Panel className="flex w-full max-w-[34rem] flex-col gap-3">{children}</Panel>
      </div>
    </SceneBox>
  );
}
