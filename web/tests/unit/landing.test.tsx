import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Landing } from "@/components/landing";
import { ApiError, type User } from "@/lib/api";
import messages from "@/messages/en.json";

import { SAMPLE_WINDOWS } from "@/lib/landing-sample";

import { renderApp } from "../render";

const prepareDemo = vi.hoisted(() => vi.fn());
vi.mock("@/lib/demo", async (original) => ({
  ...(await original<typeof import("@/lib/demo")>()),
  prepareDemo,
}));
const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));

const demoUser: User = {
  id: "u1",
  email: null,
  displayName: "Demo student",
  locale: "en",
  timezone: "Asia/Tokyo",
  permitStatus: "comprehensive",
  isDemo: true,
};

const signedOut = () => ({
  me: vi.fn(async () => {
    throw new ApiError(401, "unauthorized", "Sign in");
  }),
});

describe("Landing", () => {
  beforeEach(() => {
    router.push.mockReset();
    router.replace.mockReset();
    prepareDemo.mockReset();
  });

  it("shows the headline, the 28-hour rule and the disclaimer", () => {
    renderApp(<Landing />, signedOut());
    expect(
      screen.getByRole("heading", { level: 1, name: messages.Landing.headline }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: messages.Landing.ruleTitle })).toBeInTheDocument();
    expect(screen.getByText(messages.Common.disclaimer)).toBeInTheDocument();
    for (const ja of screen.getAllByText(messages.Common.appNameJa))
      expect(ja).toHaveAttribute("lang", "ja");
  });

  it("shows the hours left in the window on the strips, day by day", () => {
    vi.useFakeTimers();
    try {
      const { container } = renderApp(<Landing />, signedOut());
      const led = () => container.querySelector("[data-text]")?.getAttribute("data-text");
      expect(SAMPLE_WINDOWS[0]!.left).toBe(30);
      expect(led()).toBe("_0h 30m");
      act(() => vi.advanceTimersByTime(2200));
      expect(led()).toBe("_3h 30m");
      expect(screen.getByText(messages.Landing.ledLeft)).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(2200));
      expect(led()).toBe("_1h 30m");
      expect(screen.getByText(messages.Landing.ledOver)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("explains when Google sign-in isn't configured", () => {
    renderApp(<Landing />, signedOut());
    expect(screen.getByText(messages.Auth.googleUnavailable)).toBeInTheDocument();
  });

  it("starts a demo and opens the dashboard", async () => {
    const api = {
      ...signedOut(),
      startDemo: vi.fn(async () => demoUser),
      listJobs: vi.fn(async () => [{}] as never),
    };
    renderApp(<Landing />, api);
    await userEvent.click(screen.getAllByRole("button", { name: "Try the demo" })[0]!);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/home"));
    expect(api.startDemo).toHaveBeenCalledTimes(1);
  });

  it("sends a new user without jobs to onboarding", async () => {
    const api = {
      ...signedOut(),
      startDemo: vi.fn(async () => demoUser),
      listJobs: vi.fn(async () => []),
    };
    renderApp(<Landing />, api);
    await userEvent.click(screen.getAllByRole("button", { name: "Try the demo" })[0]!);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/onboarding"));
  });

  it("shows an error when the demo can't start", async () => {
    const api = {
      ...signedOut(),
      startDemo: vi.fn(async () => {
        throw new Error("network");
      }),
    };
    renderApp(<Landing />, api);
    await userEvent.click(screen.getAllByRole("button", { name: "Try the demo" })[0]!);
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.Auth.demoFailed);
  });

  describe("getting the demo ready while the page is read", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

    it("begins a second after the page, once", async () => {
      renderApp(<Landing />, signedOut());
      await pass(0);
      await pass(999);
      expect(prepareDemo).not.toHaveBeenCalled();
      await pass(1);
      expect(prepareDemo).toHaveBeenCalledOnce();
      await pass(10_000);
      expect(prepareDemo).toHaveBeenCalledOnce();
    });

    it.each([
      ["somebody is signed in", async () => demoUser],
      ["it is not known yet who is", () => new Promise<User>(() => {})],
      [
        "it cannot be known",
        async () => {
          throw new ApiError(500, "http_error", "");
        },
      ],
    ])("does not begin when %s", async (_, me) => {
      renderApp(<Landing />, { me: vi.fn(me) });
      await pass(5000);
      expect(prepareDemo).not.toHaveBeenCalled();
    });

    it("does not begin while a demo is starting", async () => {
      renderApp(<Landing />, {
        ...signedOut(),
        startDemo: vi.fn(() => new Promise<User>(() => {})),
      });
      await pass(500);
      fireEvent.click(screen.getAllByRole("button", { name: "Try the demo" })[0]!);
      await pass(5000);
      expect(prepareDemo).not.toHaveBeenCalled();
    });
  });

  it("sends a signed-in visitor straight to the app", async () => {
    renderApp(<Landing />, { me: vi.fn(async () => demoUser) });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/home"));
  });
});
