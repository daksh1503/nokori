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

describe("what is true in the street", () => {
  const shown = (over: Partial<HomeFacts>) => {
    const play = new HomePlay(stillStage(), false);
    play.show({ ...facts(3), ...over }, null);
    return play;
  };

  it("is closed until time left today is known", () => {
    const play = new HomePlay(stillStage(), false);
    expect(play.isOpen).toBe(false);
    play.show(facts(3), null);
    expect(play.isOpen).toBe(true);
    play.cover();
    expect(play.isOpen).toBe(false);
    play.waitHere();
    expect(play.isOpen).toBe(false);
  });

  it.each([
    ["brisk", true],
    ["tired", true],
    ["spent", false],
    ["asleep", false],
  ] as const)("a %s student: open is %s", (energy, isOpen) => {
    expect(shown({ energy }).isOpen).toBe(isOpen);
  });

  it("has the futon only while days are known to be over a limit", () => {
    const play = shown({ isOver: true });
    expect(play).toMatchObject({ isOver: true, futon: { leavingSince: null } });
    play.cover();
    expect(play).toMatchObject({ isOver: false, futon: null });
    play.show({ ...facts(3), isOver: true }, null);
    expect(play.futon).not.toBeNull();
    play.waitHere();
    expect(play).toMatchObject({ isOver: false, futon: null });
    expect(shown({}).futon).toBeNull();
  });

  it("lets the futon go at once without movement", () => {
    const play = shown({ isOver: true });
    play.show(facts(3), "removed");
    expect(play.futon).toBeNull();
  });
});

describe("the futon after the last week is put right", () => {
  const movingStage = () => {
    const wait = async () => true;
    return {
      ...stillStage(),
      still: false,
      now: 1234,
      whenSeen: wait,
      stir() {},
      progress: () => 1,
      timers: { now: 1234, wait, after: () => () => {} },
      particles: { add() {}, clear() {} },
    } as unknown as Stage;
  };
  const isOver = { ...facts(3), isOver: true };

  it("walks off once", async () => {
    const play = new HomePlay(movingStage(), false);
    play.show(isOver, null);
    play.cover();
    play.show(facts(3), "removed");
    await vi.waitFor(() => expect(play.futon).toEqual({ leavingSince: 1234 }));
    play.show(facts(4), "added");
    expect(play.futon).toBeNull();
  });

  it("goes on leaving when the change is told after the hours", async () => {
    const play = new HomePlay(movingStage(), false);
    play.show(isOver, null);
    const right = facts(3);
    play.show(right, null);
    await vi.waitFor(() => expect(play.futon).toEqual({ leavingSince: 1234 }));
    play.show(right, "removed");
    expect(play.futon).toEqual({ leavingSince: 1234 });
  });

  it("does not go when the hours were lost meanwhile: nobody saw it put right", () => {
    const play = new HomePlay(movingStage(), false);
    play.show(isOver, null);
    play.waitHere();
    play.show(facts(3), null);
    expect(play.futon).toBeNull();
  });
});

describe("a message waits for the change to be seen", () => {
  const stageWith = (whenSeen: () => Promise<boolean>) =>
    ({
      ...stillStage(),
      still: false,
      whenSeen,
      stir() {},
      progress: () => 1,
      timers: { now: 0, wait: async () => true, after: () => () => {} },
      particles: { add() {}, clear() {} },
    }) as unknown as Stage;

  it("until the rice has moved", async () => {
    const play = new HomePlay(
      stageWith(async () => true),
      false,
    );
    play.show(facts(3), null);
    const told = vi.fn();
    void play.whenMoved().then(told);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(told).not.toHaveBeenCalled();
    play.waitHere();
    await vi.waitFor(() => expect(told).toHaveBeenCalled());
  });

  it("also when the change is told after its hours, and they stay as they are", async () => {
    const play = new HomePlay(
      stageWith(async () => true),
      false,
    );
    const known = facts(3);
    play.show(known, null);
    const told = vi.fn();
    void play.whenMoved().then(told);
    play.show(known, "added");
    await vi.waitFor(() => expect(told).toHaveBeenCalled());
  });

  it("not at all behind an open sheet, or without movement", async () => {
    await new HomePlay(
      stageWith(() => new Promise(() => {})),
      false,
    ).whenMoved();
    await new HomePlay(stillStage(), false).whenMoved();
  });
});
