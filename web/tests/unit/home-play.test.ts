import { describe, expect, it, vi } from "vitest";

import { HomePlay, type HomeFacts } from "@/components/home/home-play";
import type { Stage } from "@/lib/pixel/stage";

/** A stage without a clock: everything stands where it ends. */
const stillStage = () =>
  ({
    still: true,
    now: 0,
    night: 0,
    redraw: vi.fn(),
    watchSkip: () => () => true,
  }) as unknown as Stage;
const facts = (rice: number): HomeFacts => ({
  fill: { rice, half: false, crumbs: false, wrapped: 2 } as unknown as HomeFacts["fill"],
  energy: "brisk",
});

describe("the lunch box while hours are counted again", () => {
  it("is closed over the old hours and opens on the new ones", () => {
    const play = new HomePlay(stillStage(), false);
    play.show(facts(13), null);
    expect(play.lid).toBe(0);

    play.cover();
    expect(play.lid).toBe(1);
    // switching the movement off meanwhile must not open it
    play.finish();
    expect(play.lid).toBe(1);

    play.show(facts(8), "added");
    expect(play).toMatchObject({ lid: 0, fill: { rice: 8 } });
  });

  it("stays closed when nothing was known, and when loading fails after all", () => {
    const play = new HomePlay(stillStage(), false);
    play.cover();
    expect(play.lid).toBe(1);
    play.show(facts(13), null);
    play.cover();
    play.waitHere();
    expect(play.lid).toBe(1);
  });
});
