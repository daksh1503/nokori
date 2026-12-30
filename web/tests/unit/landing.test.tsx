import { getDefaultNormalizer, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Landing } from "@/components/landing";
import { TownProvider } from "@/components/town/town";
import { ApiError, type User } from "@/lib/api";
import messages from "@/messages/en.json";

import { renderApp } from "../render";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("@/i18n/navigation", () => ({
  Link: "a",
  usePathname: () => "/",
  useRouter: () => router,
}));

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

const renderLanding = (api: Parameters<typeof renderApp>[1]) =>
  renderApp(
    <TownProvider>
      <Landing />
    </TownProvider>,
    api,
  );

/** "9–15 Jan" has a joiner after the dash, so that it stays on one line. */
const plain = (text: string) => text.replaceAll("\u2060", "");

describe("Landing", () => {
  beforeEach(() => {
    router.push.mockReset();
    router.replace.mockReset();
  });

  it("shows the headline, the 28-hour rule and the disclaimer", () => {
    renderLanding(signedOut());
    expect(screen.getByText(/work permit.*28 hours in any 7 days.*That is the law/)).toBeVisible();
    expect(
      screen.getByRole("heading", { level: 1, name: messages.Landing.headline }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: messages.Landing.ruleTitle })).toBeInTheDocument();
    expect(screen.getByText(messages.Common.disclaimer)).toBeInTheDocument();
    expect(screen.getByText(messages.Common.appNameJa)).toHaveAttribute("lang", "ja");
  });

  it("offers only the demo when Google sign-in isn't configured", () => {
    renderLanding(signedOut());
    expect(screen.getAllByRole("button", { name: "Try the demo" })).toHaveLength(2);
    // neither the script of Google, nor an empty place for its button
    expect(document.querySelector("script[src*='google']")).toBeNull();
    for (const demo of screen.getAllByRole("button", { name: "Try the demo" }))
      expect(demo.parentElement?.children).toHaveLength(1);
  });

  it("walks the 7 days by hand and says each total in words", async () => {
    renderLanding(signedOut());
    const street = within(screen.getByRole("region", { name: messages.Landing.streetTitle }));
    const total = (text: string) =>
      street.getByText(text, { normalizer: (s) => plain(getDefaultNormalizer()(s)) });
    expect(total("4–10 Jan: 22h of 28h")).toBeInTheDocument();
    expect(street.getByText("3h over the limit")).toHaveClass("invisible");
    const onward = street.getByRole("button", { name: messages.Landing.dayOn });
    for (let day = 0; day < 3; day++) await userEvent.click(onward);
    expect(total("7–13 Jan: 31h of 28h")).toBeInTheDocument();
    expect(street.getByText("3h over the limit")).not.toHaveClass("invisible");
    await userEvent.click(street.getByRole("button", { name: messages.Landing.dayBack }));
    expect(total("6–12 Jan: 28h of 28h")).toBeInTheDocument();
  });

  it("answers the manager's question, and the engine's next safe day", async () => {
    renderLanding(signedOut());
    const manager = within(screen.getByRole("region", { name: messages.Landing.managerTitle }));
    expect(
      manager.getByText("With this shift, 21–27 Jan would be 31h. The limit is 28h.", {
        normalizer: (s) => plain(getDefaultNormalizer()(s)),
      }),
    ).toBeInTheDocument();
    await userEvent.click(manager.getByRole("button", { name: /^Try Fri\s29\sJan, same times$/ }));
    expect(manager.getByRole("radio", { name: /^Fri\s29\sJan, 19:00–22:00$/ })).toBeChecked();
    // The key that was pressed is gone, so the focus goes on.
    expect(manager.getByRole("radio", { name: /^Fri\s29\sJan, 19:00–22:00$/ })).toHaveFocus();
    expect(manager.getByText("Yes", { selector: "p" })).toBeInTheDocument();
  });

  it("starts a demo and opens the dashboard", async () => {
    const api = {
      ...signedOut(),
      startDemo: vi.fn(async () => demoUser),
      listJobs: vi.fn(async () => [{}] as never),
    };
    renderLanding(api);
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
    renderLanding(api);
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
    renderLanding(api);
    await userEvent.click(screen.getAllByRole("button", { name: "Try the demo" })[0]!);
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.Auth.demoFailed);
  });

  it("sends a signed-in visitor straight to the app", async () => {
    renderLanding({ me: vi.fn(async () => demoUser) });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/home"));
  });
});
