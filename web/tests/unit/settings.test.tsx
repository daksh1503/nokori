import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BufferControl } from "@/components/settings/buffer-control";
import { LimitsSection } from "@/components/settings/limits";
import { ProfileSection } from "@/components/settings/profile";
import { ApiError, type LimitSettings, type LimitSettingsInput, type User } from "@/lib/api";
import { useQuery } from "@/lib/query";

import { renderApp, renderWithIntl } from "../render";

const user: User = {
  id: "u1",
  email: "student@example.com",
  displayName: "Mina",
  locale: "en",
  timezone: "Asia/Tokyo",
  permitStatus: "comprehensive",
  isDemo: false,
} as User;

vi.mock("@/components/app-shell", () => ({
  useUser: () => useQuery("me", (a) => a.me()).data ?? user,
  useToday: () => "2026-12-28",
}));

const LIMITS: LimitSettings = {
  mode: "safe",
  classWindowCapMinutes: 1680,
  vacationWindowCapMinutes: 2400,
  vacationDailyCapMinutes: 480,
  safetyBufferMinutes: 90,
  minSafetyBufferMinutes: 30,
};

const rejected = () => new ApiError(400, "invalid", "The server said no.");
const PUT_BACK = /your earlier setting is back\. The server said no\./;

function renderLimits(
  updateLimits: (l: LimitSettingsInput) => Promise<LimitSettings>,
  limits = LIMITS,
) {
  const update = vi.fn(updateLimits);
  renderApp(<LimitsSection title="Your limits" />, {
    getLimits: async () => limits,
    updateLimits: update,
  });
  return update;
}
const accept = async (l: LimitSettingsInput) => ({ ...LIMITS, ...l });
const exact = () => screen.findByRole("textbox", { name: "Safety buffer in minutes" });
const type = (el: HTMLElement, value: string) => {
  fireEvent.change(el, { target: { value } });
  fireEvent.keyDown(el, { key: "Enter" });
};

describe("limit mode", () => {
  it("asks before using Standard, then saves only the mode", async () => {
    const update = renderLimits(accept);
    fireEvent.click(await screen.findByRole("radio", { name: "Standard" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Confirm with your university/)).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Use Standard" }));

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(update).toHaveBeenCalledExactlyOnceWith({
      mode: "standard",
      classWindowCapMinutes: 1680,
      vacationWindowCapMinutes: 2400,
      vacationDailyCapMinutes: 480,
      safetyBufferMinutes: 90,
    });
    expect(screen.getByRole("radio", { name: "Standard" })).toBeChecked();
  });

  it("stays on Safe when the question is declined", async () => {
    const update = renderLimits(accept);
    fireEvent.click(await screen.findByRole("radio", { name: "Standard" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep Safe" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("radio", { name: "Safe" })).toBeChecked();
    expect(update).not.toHaveBeenCalled();
  });

  it("goes back to Safe at once, without a question", async () => {
    const update = renderLimits(accept, { ...LIMITS, mode: "standard" });
    fireEvent.click(await screen.findByRole("radio", { name: "Safe" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(update.mock.calls[0]![0].mode).toBe("safe");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("puts the old mode back and says so when saving fails", async () => {
    renderLimits(() => Promise.reject(rejected()));
    fireEvent.click(await screen.findByRole("radio", { name: "Standard" }));
    fireEvent.click(screen.getByRole("button", { name: "Use Standard" }));
    expect(await screen.findByText(PUT_BACK)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("radio", { name: "Safe" })).toBeChecked());
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });
});

describe("safety buffer", () => {
  it.each([
    { min: 30, typed: "30", saves: 30 }, // exactly the minimum
    { min: 30, typed: "29", saves: null }, // one minute under
    { min: 45, typed: "45", saves: 45 }, // the minimum is the API's, not ours
    { min: 45, typed: "44", saves: null },
    { min: 30, typed: "", saves: null },
    { min: 30, typed: "60.5", saves: null },
    { min: 30, typed: "90", saves: undefined }, // unchanged: nothing to save, no error
  ])("minimum $min, typed '$typed'", ({ min, typed, saves }) => {
    const onSave = vi.fn();
    renderWithIntl(<BufferControl value={90} min={min} onSave={onSave} />);
    const field = screen.getByRole("textbox", { name: "Safety buffer in minutes" });
    type(field, typed);
    if (typeof saves === "number") {
      expect(onSave).toHaveBeenCalledExactlyOnceWith(saves);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    } else {
      expect(onSave).not.toHaveBeenCalled();
      expect(field).toHaveValue("90");
      if (saves === null) {
        const alert = screen.getByRole("alert");
        expect(alert).toHaveTextContent(
          /^\d+$/.test(typed) ? `at least ${min} minutes` : "whole minutes",
        );
      } else expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    }
  });

  it("gives the slider the API's minimum and reads out hours and minutes", () => {
    renderWithIntl(<BufferControl value={90} min={45} onSave={vi.fn()} />);
    const slider = screen.getByRole("slider", { name: "Safety buffer" });
    expect(slider).toHaveAttribute("min", "45");
    expect(slider).toHaveAttribute("aria-valuetext", "1h 30m");
  });

  it("saves a drag once, when the handle is let go", () => {
    const onSave = vi.fn();
    renderWithIntl(<BufferControl value={90} min={30} onSave={onSave} />);
    const slider = screen.getByRole("slider");
    fireEvent.pointerDown(slider);
    for (const value of ["95", "110", "120"]) fireEvent.change(slider, { target: { value } });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.pointerUp(slider);
    expect(onSave).toHaveBeenCalledExactlyOnceWith(120);
  });

  it("puts the old buffer back and says so when saving fails", async () => {
    renderLimits(() => Promise.reject(rejected()));
    const field = await exact();
    type(field, "120");
    expect(await screen.findByText(PUT_BACK)).toBeInTheDocument();
    await waitFor(() => expect(field).toHaveValue("90"));
  });

  it("a failed change does not undo, or travel with, the one after it", async () => {
    let calls = 0;
    const update = renderLimits((l) => (calls++ ? accept(l) : Promise.reject(rejected())), {
      ...LIMITS,
      mode: "standard",
    });
    type(await exact(), "120");
    fireEvent.click(screen.getByRole("radio", { name: "Safe" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(update.mock.calls[1]![0]).toMatchObject({ mode: "safe", safetyBufferMinutes: 90 });
    await waitFor(() => expect(screen.getByRole("radio", { name: "Safe" })).toBeChecked());
    expect(await exact()).toHaveValue("90");
  });
});

describe("two changes to the same setting", () => {
  it("an older one that fails does not replace a newer one that was saved", async () => {
    let calls = 0;
    let fail = () => {};
    const first = new Promise<never>((_, reject) => (fail = () => reject(rejected())));
    const update = renderLimits((l) => (calls++ ? accept(l) : first));
    type(await exact(), "60");
    type(await exact(), "45");
    fail();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    await screen.findByText("Saved");
    expect(await exact()).toHaveValue("45");
    expect(screen.queryByText(/earlier setting is back/)).not.toBeInTheDocument();
  });
});

describe("profile", () => {
  function renderProfile(updateMe: (p: object) => Promise<User>) {
    const update = vi.fn(updateMe);
    renderApp(<ProfileSection title="You" />, { me: async () => user, updateMe: update });
    return update;
  }

  it("saves the name once, on Enter and then leaving the field", async () => {
    const update = renderProfile(async (p) => ({ ...user, ...p }));
    const field = await screen.findByRole("textbox", { name: "Display name" });
    type(field, "  Mina K  ");
    fireEvent.blur(field);
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(update).toHaveBeenCalledExactlyOnceWith({ displayName: "Mina K" });
  });

  it("never saves an empty name", async () => {
    const update = renderProfile(async (p) => ({ ...user, ...p }));
    const field = await screen.findByRole("textbox", { name: "Display name" });
    type(field, "   ");
    expect(field).toHaveValue("Mina");
    expect(screen.getByRole("alert")).toHaveTextContent("can't be empty");
    expect(update).not.toHaveBeenCalled();
  });

  it("puts the old permit answer back when saving fails", async () => {
    renderProfile(() => Promise.reject(rejected()));
    await screen.findByRole("textbox", { name: "Display name" });
    fireEvent.click(screen.getByRole("radio", { name: "Not yet" }));
    expect(await screen.findByText(PUT_BACK)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("radio", { name: "I have one" })).toBeChecked());
  });
});
beforeEach(() => vi.clearAllMocks());
