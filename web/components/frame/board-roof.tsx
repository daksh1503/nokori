"use client";

import { drawBoardRoof } from "@/components/board-scene";
import { SceneBox, useScene } from "@/components/town/scene";

/** The tiled roof over the notice board, with the cat and the sparrow. */
export function BoardRoof({ className = "" }: { className?: string }) {
  const scene = useScene(drawBoardRoof);
  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className={`h-[calc(var(--u)*34)] shrink-0 ${className}`}
    />
  );
}
