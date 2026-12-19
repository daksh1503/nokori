import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";

import { NightLine, SceneMotionToggle, useSceneMotion } from "@/components/scene";
import { clearPreferences, getPreference, setPreference } from "@/lib/storage";
import messages from "@/messages/en.json";

function Harness() {
  const [paused, toggle] = useSceneMotion();
  return (
    <>
      <NightLine paused={paused} />
      <SceneMotionToggle paused={paused} onToggle={toggle} />
    </>
  );
}

const renderScene = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Harness />
    </NextIntlClientProvider>,
  );

describe("background scene motion", () => {
  beforeEach(() => clearPreferences());

  it("plays by default and pauses on request, remembering the choice", async () => {
    const { container } = renderScene();
    const button = screen.getByRole("button", { name: "Pause background animation" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelector("svg.scene-paused")).toBeNull();

    await userEvent.click(button);
    expect(screen.getByRole("button", { name: "Play background animation" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(container.querySelector("svg.scene-paused")).not.toBeNull();
    expect(getPreference("sceneMotion")).toBe("paused");
  });

  it("starts paused when the preference is saved, and plays again", async () => {
    setPreference("sceneMotion", "paused");
    renderScene();
    await userEvent.click(screen.getByRole("button", { name: "Play background animation" }));
    expect(getPreference("sceneMotion")).toBeNull();
    expect(screen.getByRole("button", { name: "Pause background animation" })).toBeVisible();
  });

  it("hides the decoration from assistive technology", () => {
    const { container } = renderScene();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
