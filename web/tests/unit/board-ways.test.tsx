import { act, cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UserContext } from "@/components/frame/user";
import { SheetsProvider, useSheets } from "@/components/sheets";
import type { Job, Shift, User } from "@/lib/api";

import { renderApp } from "../render";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  usePathname: () => "/home",
}));
vi.mock("@/components/town/town", () => ({
  useDoor: () => {},
  useTown: () => ({ go: () => {} }),
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const day = "2099-01-05";
const shift: Shift = {
  id: "s1",
  jobId: "j1",
  branchId: null,
  date: day,
  start: "17:00",
  end: "22:00",
  endsNextDay: false,
  breakMinutes: 0,
  workedMinutes: 300,
  startAt: `${day}T17:00:00+09:00`,
  endAt: `${day}T22:00:00+09:00`,
  source: "manual",
  note: "",
  createdAt: "",
  updatedAt: "",
};

function Street() {
  const { openBoard } = useSheets();
  return <button onClick={openBoard}>the board</button>;
}

const settled = () => act(() => new Promise((r) => setTimeout(r, 80)));
const board = () => screen.findByRole("dialog", { name: /^Shifts/ });

/** Every way from the board into another sheet, and what has the focus afterwards. */
const ways: [string, () => Promise<unknown>, RegExp][] = [
  [
    "the key Add",
    () => userEvent.click(screen.getByRole("button", { name: "Add a shift" })),
    /^Add/,
  ],
  ["N", () => userEvent.keyboard("n"), /^Add a shift/],
  [
    "the key Check",
    () => userEvent.click(screen.getByRole("button", { name: "Can I take a shift?" })),
    /^Can I/,
  ],
  ["C", () => userEvent.keyboard("c"), /^Can I take a shift/],
  ["a slip", () => userEvent.click(screen.getByRole("button", { name: /17:00–22:00/ })), /17:00/],
];

describe("from the board into another sheet and back", () => {
  beforeEach(async () => {
    window.history.pushState({ page: "street" }, "");
    renderApp(
      <UserContext.Provider value={{ permitStatus: "comprehensive" } as User}>
        <SheetsProvider today="2099-01-04">
          <Street />
        </SheetsProvider>
      </UserContext.Provider>,
      {
        me: async () => ({ permitStatus: "comprehensive", timezone: "Asia/Tokyo" }) as User,
        listJobs: async () => [{ id: "j1", name: "Ramen shop", color: "#c2410c" } as Job],
        listBranches: async () => [],
        listShifts: async (from) => (from === "2099-01-04" ? [shift] : []),
        calendar: async () => ({ days: [], over: [] }),
        checkShift: () => new Promise(() => {}),
      },
    );
    await userEvent.click(screen.getByRole("button", { name: "the board" }));
    await screen.findByRole("button", { name: /17:00–22:00/ });
    await settled();
  });

  // What is open takes its entries away; the next test starts after that.
  afterEach(async () => {
    cleanup();
    await settled();
  });

  it.each(ways)("%s: Escape leads back to it", async (_, go, name) => {
    await go();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /^Shifts/ })).toBeNull());
    await userEvent.keyboard("{Escape}");
    await board();
    await waitFor(() => expect(screen.getByRole("button", { name })).toHaveFocus());
  });

  it.each(ways)("%s: Back, and Back again", async (_, go) => {
    await go();
    await settled();
    act(() => window.history.back());
    await board();
    await settled();
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "the board" })).toHaveFocus());
    await settled();
    expect(window.history.state).toEqual({ page: "street" });
  });
});
