import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RollingWindow, SceneMotionToggle, useSceneMotion } from "@/components/scene";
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

const pos = (c: HTMLElement) => c.querySelector("[data-pos]")?.getAttribute("data-pos");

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

  it("stays still and drops the pause button when less motion is requested", () => {
    mockReducedMotion(true);
    vi.useFakeTimers();
    const { container } = wrap(<Landing />);
    expect(screen.queryByRole("button")).toBeNull();
    act(() => vi.advanceTimersByTime(6600));
    expect(pos(container)).toBe("28");
  });
});
