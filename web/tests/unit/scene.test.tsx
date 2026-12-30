import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RollingWindow, SceneMotionToggle, useRolling, useSceneMotion } from "@/components/scene";
import { SAMPLE, SAMPLE_WINDOWS } from "@/lib/landing-sample";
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
  const roll = useRolling(paused);
  return (
    <>
      <RollingWindow {...roll} status="ok" />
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
    const { container } = wrap(
      <RollingWindow day={0} pos={28} glides={false} arrived={() => {}} status="ok" />,
    );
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

describe("the landing page's sample", () => {
  // The figures come from the rules engine; this only catches shifts and
  // figures that have drifted apart.
  it("has figures that match the shifts drawn", () => {
    expect(SAMPLE_WINDOWS).toHaveLength(SAMPLE.length);
    SAMPLE_WINDOWS.forEach(({ left, status }, day) => {
      const drawn = Array.from({ length: 7 }, (_, i) => SAMPLE[(day + i) % SAMPLE.length]!)
        .flat()
        .reduce((sum, p) => sum + (p.e - p.s) * 60, 0);
      expect(28 * 60 - drawn).toBe(left);
      expect(status).toBe(left < 0 ? "over" : left <= 90 ? "caution" : "ok");
    });
  });

  it("shows every status, and one window exactly at the limit", () => {
    expect(new Set(SAMPLE_WINDOWS.map((w) => w.status))).toEqual(
      new Set(["ok", "caution", "over"]),
    );
    expect(SAMPLE_WINDOWS).toContainEqual({ left: 0, status: "caution" });
  });
});
