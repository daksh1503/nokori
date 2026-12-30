import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { SceneBox, useScene } from "@/components/town/scene";
import type { Stage } from "@/lib/pixel/stage";

let measured: (() => void)[];

beforeEach(() => {
  measured = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(run: () => void) {
        measured.push(run);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    clearRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("draws nothing any more once the scene has left the page", () => {
  const draw = vi.fn();
  let stage: Stage | null = null;
  function Scene() {
    const scene = useScene(draw);
    stage = scene.stage;
    return <SceneBox {...scene}>{null}</SceneBox>;
  }
  const { container } = render(<Scene />);
  act(() => measured.forEach((run) => run()));
  act(() => stage!.redraw());
  expect(draw).toHaveBeenCalled();

  // React takes the boxes off the page first, and stops the stage a moment later.
  draw.mockClear();
  const scene = container.firstElementChild!;
  scene.remove();
  stage!.redraw();
  expect(draw).not.toHaveBeenCalled();
  container.append(scene);
});
