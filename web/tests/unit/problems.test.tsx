import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BoardSheet } from "@/components/board-sheet";
import { UserContext } from "@/components/frame/user";
import { Home } from "@/components/home/home";
import { StatusWord } from "@/components/status-word";
import type { User } from "@/lib/api";

import { NOW, TODAY, type AccountName } from "../../e2e/accounts";
import { recordedApi } from "../recorded";
import { renderApp, renderWithIntl } from "../render";

vi.mock("@/components/town/town", () => ({
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
  useDoor: () => {},
  useTown: () => ({ go() {}, goInside: (open: () => void) => open() }),
}));
vi.mock("@/components/sheets", () => ({
  useSheets: () => ({ openBoard() {}, openCheck() {}, openShift() {}, lastChange: null }),
}));

const none = () => {};
const screens = {
  Home: <Home />,
  "the notice board": (
    <BoardSheet open onClose={none} today={TODAY} onAdd={none} onCheck={none} onOpenShift={none} />
  ),
};

/** Each problem as it is written on the screen: its words, and where its "Fix" leads. */
async function problemsOn(name: keyof typeof screens, account: AccountName) {
  const user = { permitStatus: "comprehensive", timezone: "Asia/Tokyo" } as User;
  renderApp(
    <UserContext.Provider value={user}>{screens[name]}</UserContext.Provider>,
    recordedApi(account),
  );
  const links = await screen.findAllByRole("link", { name: /^Fix/ });
  return links.map((link) => ({
    words: link.parentElement?.textContent?.replaceAll("\u00a0", " "),
    name: link.getAttribute("aria-label")?.replaceAll("\u00a0", " "),
    href: link.getAttribute("href"),
  }));
}

describe.each(["Home", "the notice board"] as const)("%s", (name) => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) }));
  afterEach(() => vi.useRealTimers());

  it("hides no problem: one that starts late, one over two months, one beside another", async () => {
    const problems = await problemsOn(name, "troubles");
    expect(problems.map((p) => p.words)).toHaveLength(4);
    expect(problems.map((p) => p.words)).toEqual(
      expect.arrayContaining([
        "8h over the limit3–9 JanFix",
        "2h over the limit26 Jan–1 FebFix",
        "1h over the 8h limit for a vacation daySun 7 FebFix",
        "2h over the limit19–25 FebFix",
      ]),
    );
  });

  it("names the day when a vacation day is the problem, also beside the 7 days from it", async () => {
    const problems = await problemsOn(name, "two-at-once");
    expect(problems).toHaveLength(2);
    expect(problems).toEqual(
      expect.arrayContaining([
        {
          words: "1h over the 8h limit for a vacation daySun 7 FebFix",
          name: "Fix Sun 7 Feb",
          href: "/calendar?fix=2027-02-07&to=2027-02-07",
        },
        {
          words: "5h over the limit7–13 FebFix",
          name: "Fix 7–13 Feb",
          href: "/calendar?fix=2027-02-07&to=2027-02-13",
        },
      ]),
    );
  });
});

describe("a status", () => {
  it.each([
    ["ok", "Under the limit"],
    ["caution", "No time left"],
    ["over", "Over the limit"],
  ] as const)("%s is a word, and its sign is only for the eye", (status, word) => {
    const { container } = renderWithIntl(<StatusWord status={status} />);
    expect(within(container).getByText(word)).toBeVisible();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
