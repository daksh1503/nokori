import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TownProvider, useDoor, useTown } from "@/components/town/town";

const router = vi.hoisted(() => ({ push: vi.fn(), path: "/home" }));
vi.mock("@/i18n/navigation", () => ({
  Link: "a",
  usePathname: () => router.path,
  useRouter: () => router,
}));

/** A pen that only takes note of whether the window is dark. */
const pen = { clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: "" };
const veil = () => document.querySelector<HTMLCanvasElement>("canvas.fixed")!;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const WALK_MS = 300;
const walk = () =>
  new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), WALK_MS);
  });

const openCheck = vi.fn();
function Street() {
  const { go } = useTown();
  const { goInside } = useTown();
  useDoor(true, { leave: walk });
  return (
    <>
      <button type="button" onClick={() => go("/calendar")}>
        Calendar
      </button>
      <button type="button" onClick={() => goInside(openCheck, { x: 10, y: 10 })}>
        Check
      </button>
    </>
  );
}
const show = () =>
  render(
    <TownProvider>
      <Street />
    </TownProvider>,
  );

const key = (name: string) => screen.getByRole("button", { name });
const tap = (name = "Calendar") => {
  fireEvent.pointerDown(key(name));
  fireEvent.click(key(name));
};
const pressEnter = (name = "Calendar") => {
  fireEvent.keyDown(key(name), { key: "Enter" });
  fireEvent.click(key(name));
};

beforeEach(() => {
  vi.useFakeTimers();
  router.push.mockClear();
  openCheck.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(pen as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("the closing circle", () => {
  it("closes after the walk and opens again", async () => {
    show();
    tap();
    await pass(WALK_MS + 40);
    expect(veil().hidden).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
    await pass(200);
    expect(router.push).toHaveBeenCalledWith("/calendar");
    await pass(3000);
    expect(veil().hidden).toBe(true);
  });

  // 300 ms of walk, 160 ms of circle, then dark until the next screen is there
  it.each([0, 100, 290, 310, 350, 400, 450, 470, 600])(
    "never leaves the window dark when Enter comes %i ms after a tap",
    async (ms) => {
      show();
      tap();
      await pass(ms);
      pressEnter();
      await pass(20);
      expect(router.push).toHaveBeenLastCalledWith("/calendar");
      expect(veil().hidden).toBe(true);
      await pass(5000);
      expect(veil().hidden).toBe(true);
    },
  );
});

describe("into the telephone box", () => {
  it("opens the check under a quick circle, and the window is free again", async () => {
    show();
    tap("Check");
    expect(veil().hidden).toBe(false);
    expect(openCheck).not.toHaveBeenCalled();
    await pass(110);
    expect(openCheck).toHaveBeenCalledOnce();
    await pass(600);
    expect(veil().hidden).toBe(true);
  });

  it("opens at once by keyboard", () => {
    show();
    pressEnter("Check");
    expect(openCheck).toHaveBeenCalledOnce();
    expect(veil().hidden).toBe(true);
  });

  it.each([0, 40, 95, 150, 300])("is free after Enter on another way %i ms later", async (ms) => {
    show();
    tap("Check");
    await pass(ms);
    pressEnter("Calendar");
    await pass(1000);
    expect(router.push).toHaveBeenCalledWith("/calendar");
    expect(veil().hidden).toBe(true);
  });
});
