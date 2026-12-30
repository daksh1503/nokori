import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { Switches } from "@/components/home/switches";
import { canMove } from "@/lib/movement";
import { clearPreferences, getPreference, setPreference } from "@/lib/storage";

import { renderApp } from "../render";

const deviceWants = (lessMovement: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: lessMovement && query.includes("reduced-motion"),
    addEventListener() {},
    removeEventListener() {},
  }));

afterEach(() => {
  clearPreferences();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.motion;
});

it("the cat stops all movement, and the choice is remembered", async () => {
  deviceWants(false);
  renderApp(<Switches />);
  await userEvent.click(screen.getByRole("button", { name: "Movement: on" }));
  expect(screen.getByRole("button", { name: "Movement: off" })).toBeInTheDocument();
  expect(document.documentElement.dataset.motion).toBe("off");
  expect(getPreference("sceneMotion")).toBe("paused");

  await userEvent.click(screen.getByRole("button", { name: "Movement: off" }));
  expect(canMove()).toBe(true);
  expect(getPreference("sceneMotion")).toBeNull();
});

it("a stop from an earlier visit still counts", () => {
  deviceWants(false);
  setPreference("sceneMotion", "paused");
  renderApp(<Switches />);
  expect(canMove()).toBe(false);
  expect(screen.getByRole("button", { name: "Movement: off" })).toBeInTheDocument();
});

it("a device that asks for less movement is obeyed, and the switch says why", async () => {
  deviceWants(true);
  renderApp(<Switches />);
  const cat = screen.getByRole("button", {
    name: "Movement: off. Your device asks for less movement.",
  });
  await userEvent.click(cat);
  expect(canMove()).toBe(false);
  expect(cat).toHaveAttribute("aria-disabled", "true");
});
