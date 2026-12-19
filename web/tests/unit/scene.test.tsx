import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RollingWindow, SceneMotionToggle, WindowWalk, useSceneMotion } from "@/components/scene";
import type { Meter, OutlookDay, Status } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { clearPreferences, getPreference, setPreference } from "@/lib/storage";
import messages from "@/messages/en.json";

const wrap = (ui: ReactElement) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      {ui}
    </NextIntlClientProvider>,
  );

function Landing() {
  const [paused, toggle] = useSceneMotion();
  return (
    <>
      <RollingWindow paused={paused} />
      <SceneMotionToggle paused={paused} onToggle={toggle} />
    </>
  );
}

const meter = (used: number): Meter => {
  const remaining = 1680 - used;
  const status: Status = remaining < 0 ? "over" : remaining <= 90 ? "caution" : "ok";
  return {
    rule: "class_window_cap",
    capMinutes: 1680,
    usedMinutes: used,
    remainingMinutes: remaining,
    bufferLeftMinutes: remaining - 90,
    status,
  };
};
const outlook = (used: number[]): OutlookDay[] =>
  used.map((u, i) => {
    const date = addDays("2026-12-19", i);
    return {
      date,
      kind: "class",
      minutes: 240,
      windowStart: addDays(date, -6),
      window: meter(u),
      binding: meter(u),
    };
  });

const pos = (c: HTMLElement) => c.querySelector("[data-pos]")?.getAttribute("data-pos");
const lens = (c: HTMLElement) => c.querySelector("[data-window]")?.getAttribute("data-window");

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query.includes("reduce"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe("background scenes", () => {
  beforeEach(() => clearPreferences());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("plays by default and pauses on request, remembering the choice", async () => {
    wrap(<Landing />);
    const button = screen.getByRole("button", { name: "Pause background animation" });
    expect(button).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(button);
    expect(screen.getByRole("button", { name: "Play background animation" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getPreference("sceneMotion")).toBe("paused");

    await userEvent.click(screen.getByRole("button", { name: "Play background animation" }));
    expect(getPreference("sceneMotion")).toBeNull();
  });

  it("rolls the landing ribbon one day per step, and not while paused", () => {
    vi.useFakeTimers();
    const { container, unmount } = wrap(<Landing />);
    expect(pos(container)).toBe("28");
    act(() => vi.advanceTimersByTime(2200));
    expect(pos(container)).toBe("29");
    unmount();

    setPreference("sceneMotion", "paused");
    const paused = wrap(<Landing />);
    act(() => vi.advanceTimersByTime(6600));
    expect(pos(paused.container)).toBe("28");
  });

  it("hides the decoration from assistive technology", () => {
    const { container } = wrap(<RollingWindow paused />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("rests Home's window on the tightest 7 days when paused", () => {
    const used = Array.from({ length: 28 }, () => 600);
    used[19] = 1681; // one minute over, in the window ending on day 19
    const days = outlook(used);
    const { container } = wrap(<WindowWalk days={days} paused />);
    expect(lens(container)).toBe(days[19]!.windowStart);
  });

  it("walks Home's window one day per step from the first full week", () => {
    vi.useFakeTimers();
    const days = outlook(Array.from({ length: 28 }, () => 600));
    const { container } = wrap(<WindowWalk days={days} paused={false} />);
    expect(lens(container)).toBe(days[6]!.windowStart);
    act(() => vi.advanceTimersByTime(2400));
    expect(lens(container)).toBe(days[7]!.windowStart);
  });

  it("shows nothing for fewer than 7 days", () => {
    const { container } = wrap(<WindowWalk days={outlook([600, 600, 600])} paused />);
    expect(container).toBeEmptyDOMElement();
  });

  it("stays still and drops the pause button when less motion is requested", () => {
    mockReducedMotion(true);
    vi.useFakeTimers();
    const { container } = wrap(<Landing />);
    expect(screen.queryByRole("button")).toBeNull();
    act(() => vi.advanceTimersByTime(6600));
    expect(pos(container)).toBe("28");
  });
});
