import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CheckSheet } from "@/components/check-sheet";
import { verdictOf } from "@/components/check/question";
import { SLOW_MS, STOP_MS, WAIT_MS } from "@/components/check/use-check";
import type { ApiClient, Job, LimitSettings, ShiftCheck } from "@/lib/api";

import { checkOf, renderApp } from "../render";

vi.mock("@/i18n/navigation", () => ({
  Link: "a",
  usePathname: () => "/home",
  useRouter: () => ({ push: vi.fn() }),
}));

const job: Job = {
  id: "j1",
  name: "Konbini",
  color: "#0F766E",
  hourlyWageYen: 1150,
  transportYenPerShift: 0,
  payPeriodCloseDay: null,
  archived: false,
  createdAt: "",
  updatedAt: "",
};

const known: Partial<ApiClient> = {
  listBranches: async () => [],
  getLimits: async () => ({ mode: "safe" }) as LimitSettings,
};

const press = () => userEvent.click(screen.getByRole("button", { name: "Check these times" }));

/** Opens "Can I take this shift?" for Sat 19 Dec, 18:00–21:00, without asking yet. */
function open(checkShift: ApiClient["checkShift"], more: Partial<ApiClient> = {}) {
  const onAdd = vi.fn();
  renderApp(
    <CheckSheet
      initial={{ date: "2026-12-19", start: "18:00", end: "21:00", breakMinutes: "" }}
      onClose={() => {}}
      onAdd={onAdd}
    />,
    { checkShift, listJobs: async () => [job], listShifts: async () => [], ...known, ...more },
  );
  return { onAdd };
}

/** Opens it and asks; the engine gives these answers in turn. */
async function ask(...checks: ShiftCheck[]) {
  const checkShift = vi.fn(async () => checks.at(-1)!);
  for (const c of checks) checkShift.mockResolvedValueOnce(c);
  open(checkShift);
  await press();
  return { checkShift };
}

/** All text of the dialog; ranges of dates stand in elements of their own. */
const dialog = () => screen.getByRole("dialog");

// The rolling example: 26h already worked, 28h cap, 1h 30m buffer.
describe("the answer", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:00+09:00") }));
  afterEach(() => vi.useRealTimers());

  it.each([
    [29, "yes", "Yes"], // one minute under the max safe length
    [30, "yes", "Yes"], // exactly the max safe length: the buffer is whole
    [31, "risky", "Risky"], // one minute into the buffer
    [120, "risky", "Risky"], // exactly at the legal limit
    [121, "no", "No"], // one minute over
  ] as const)("%i minutes: %s", async (minutes, verdict, word) => {
    const check = checkOf(minutes);
    expect(verdictOf(check)).toBe(verdict);
    await ask(check);
    expect(await screen.findByText(word)).toBeInTheDocument();
  });

  it("names the hours, the limit and the days, and calls the legal most risky", async () => {
    await ask(checkOf(121));
    await screen.findByText("No");
    expect(dialog()).toHaveTextContent(
      "With this shift, 15–21 Dec would be 28h 1m. The limit is 28h.",
    );
    await userEvent.click(screen.getByRole("button", { name: "What does the law allow?" }));
    expect(
      screen.getByText("With your safety buffer kept: up to 30m, if no other shift is in the way."),
    ).toBeVisible();
    expect(
      screen.getByText(/the law allows up to 2h, if no other shift is in the way\. Risky:/),
    ).toBeVisible();
    expect(
      screen.getByText(
        "The busiest 7 days with this shift: 28h 1m, 15–21 Dec. Without it: 26h, 15–21 Dec.",
      ),
    ).toBeVisible();
  });

  it("at exactly the limit says how much of the buffer is used", async () => {
    await ask(checkOf(120));
    await screen.findByText("Risky");
    expect(dialog()).toHaveTextContent(
      "Risky. With this shift, 15–21 Dec would be 28h of 28h. That uses all of your safety buffer of 1h 30m. A late finish could break the limit.",
    );
  });

  it("one minute into the buffer says that it is inside it", async () => {
    await ask(checkOf(31));
    await screen.findByText("Risky");
    expect(dialog()).toHaveTextContent(
      "Risky. With this shift, 15–21 Dec would be 26h 31m of 28h. That is inside your safety buffer of 1h 30m.",
    );
  });

  it("a yes names its days and its limit", async () => {
    await ask(checkOf(20));
    await screen.findByText("Yes");
    expect(dialog()).toHaveTextContent(
      "Yes. With this shift, 15–21 Dec would be 26h 20m. The limit is 28h.",
    );
    expect(dialog()).not.toHaveTextContent("Standard mode");
  });

  it("a yes in Standard mode asks to confirm it with the university", async () => {
    open(async () => checkOf(20), {
      getLimits: async () => ({ mode: "standard" }) as LimitSettings,
    });
    await press();
    await screen.findByText("Yes");
    expect(dialog()).toHaveTextContent(
      "Counted in Standard mode: confirm it with your university.",
    );
  });

  it("waits with a yes until the mode is known", async () => {
    let answer = (() => {}) as (limits: LimitSettings) => void;
    open(async () => checkOf(20), { getLimits: () => new Promise((r) => (answer = r)) });
    await press();
    await act(() => new Promise((done) => setTimeout(done, WAIT_MS + 200)));
    expect(screen.queryByText("Yes")).not.toBeInTheDocument();
    await act(async () => answer({ mode: "safe" } as LimitSettings));
    expect(await screen.findByText("Yes")).toBeInTheDocument();
  });

  it("gives no yes when the mode cannot be loaded, and asks for it again", async () => {
    const getLimits = vi
      .fn(async () => ({ mode: "standard" }) as LimitSettings)
      .mockRejectedValueOnce(new TypeError("offline"));
    open(async () => checkOf(20), { getLimits });
    await press();
    expect(await screen.findByText("Not checked")).toBeInTheDocument();
    expect(screen.queryByText("Yes")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Yes")).toBeInTheDocument();
    expect(dialog()).toHaveTextContent("Counted in Standard mode");
  });

  it("still says no when the mode cannot be loaded", async () => {
    open(async () => checkOf(121), { getLimits: () => Promise.reject(new TypeError("offline")) });
    await press();
    expect(await screen.findByText("No")).toBeInTheDocument();
  });

  it("says every line of the answer to screen readers", async () => {
    const check = checkOf(121);
    check.issues[0]!.preExisting = true;
    await ask(check);
    await screen.findByText("No");
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "No. With this shift, 15–21 Dec would be 28h 1m. The limit is 28h. It is already 26h without it.",
      ),
    );
  });

  it("only the chosen one of each group of choices is a stop for Tab", async () => {
    open(async () => checkOf(20));
    const stops = screen
      .getAllByRole<HTMLInputElement>("radio")
      .filter((radio) => radio.tabIndex >= 0);
    expect(stops.map((radio) => radio.checked)).toEqual([true, true]); // the day and the break
  });

  it("has nothing risky to name when the law allows no more than the safe time", async () => {
    await ask(checkOf(121, { maxSafeMinutes: 60, legalMaxMinutes: 60 }));
    await userEvent.click(await screen.findByRole("button", { name: "What does the law allow?" }));
    expect(
      await screen.findByText(
        "With your safety buffer kept: up to 1h, if no other shift is in the way.",
      ),
    ).toBeVisible();
    expect(screen.queryByText(/Risky:/)).not.toBeInTheDocument();
  });

  it("gives no answer before anything was asked, and asks at the first touch", async () => {
    const checkShift = vi.fn(async () => checkOf(20));
    open(checkShift);
    expect(await screen.findByText("Which shift?")).toBeInTheDocument();
    await new Promise((done) => setTimeout(done, 400));
    expect(checkShift).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "End: 30 minutes later" }));
    expect(await screen.findByText("Yes")).toBeInTheDocument();
    expect(checkShift).toHaveBeenCalledWith(expect.objectContaining({ end: "21:30" }));
  });

  it("says that the break is wrong, not the times", async () => {
    await ask(checkOf(20));
    await userEvent.click(screen.getByRole("radio", { name: "Other" }));
    await userEvent.type(screen.getByLabelText("Break in minutes"), "2x");
    expect(await screen.findByText("What break?")).toBeInTheDocument();
    expect(dialog()).not.toHaveTextContent("Choose the times");
  });

  it("asks again when the app comes back into view", async () => {
    const { checkShift } = await ask(checkOf(20), checkOf(121));
    await screen.findByText("Yes");
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(screen.queryByText("Yes")).not.toBeInTheDocument();
    expect(await screen.findByText("No")).toBeInTheDocument();
    expect(checkShift).toHaveBeenCalledTimes(2);
  });

  it("keeps a place for a shorter shift that is still being checked", async () => {
    const long = checkOf(180, { maxSafeMinutes: 119, nextSafeDate: "2026-12-26" });
    let answer = (() => {}) as (check: ShiftCheck) => void;
    const checkShift = vi
      .fn()
      .mockResolvedValueOnce(long)
      .mockReturnValueOnce(new Promise<ShiftCheck>((r) => (answer = r)));
    open(checkShift);
    await press();
    expect(await screen.findByRole("button", { name: /^Try Sat/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Checking a shorter shift…" })).toBeDisabled();
    answer(checkOf(20));
    expect(await screen.findByRole("button", { name: "Make it 18:00–19:45" })).toBeEnabled();
  });

  it("says that it is slow, then stops, and an answer that comes later is ignored", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date("2026-12-18T12:00+09:00") });
    let answer = (() => {}) as (check: ShiftCheck) => void;
    open(() => new Promise<ShiftCheck>((r) => (answer = r)));
    act(() => screen.getByRole("button", { name: "Check these times" }).click());
    expect(dialog()).toHaveTextContent("Checking...");
    await act(() => vi.advanceTimersByTimeAsync(WAIT_MS + SLOW_MS));
    expect(dialog()).toHaveTextContent("Still checking, the connection is slow.");
    await act(() => vi.advanceTimersByTimeAsync(STOP_MS - SLOW_MS));
    expect(screen.getByText("Not checked")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    answer(checkOf(20));
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(screen.queryByText("Yes")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Not checked")).toBeInTheDocument());
  });

  it("shows overlapping shifts instead of hours", async () => {
    const check = checkOf(60, {
      overlaps: [{ id: "s1", jobId: "j1", date: "2026-12-19", start: "17:00", end: "22:00" }],
    });
    expect(verdictOf(check)).toBe("overlap");
    await ask(check);
    const item = (await screen.findByText("Sat 19 Dec, 17:00–22:00")).closest("li");
    expect(item).toHaveTextContent("Konbini");
    expect(dialog()).toHaveTextContent("You already work then:");
    expect(dialog()).not.toHaveTextContent("safety buffer");
    expect(screen.queryByRole("button", { name: "Add this shift" })).not.toBeInTheDocument();
  });

  it("explains days that were already over", async () => {
    const check = checkOf(121);
    check.issues[0]!.preExisting = true;
    check.busiestBefore.start = "2026-12-14"; // other days than the ones in the reason
    await ask(check);
    await screen.findByText("No");
    expect(dialog()).toHaveTextContent("That limit is already broken without it.");
  });

  it("offers a shorter shift only after the engine said yes to it", async () => {
    const long = checkOf(180, { maxSafeMinutes: 119 });
    const { checkShift } = await ask(long, checkOf(20));
    expect(await screen.findByRole("button", { name: "Make it 18:00–19:45" })).toBeInTheDocument();
    expect(checkShift).toHaveBeenLastCalledWith(expect.objectContaining({ end: "19:45" }));
  });

  it("does not offer a shorter shift that the engine calls risky", async () => {
    const long = checkOf(180, { maxSafeMinutes: 119, nextSafeDate: "2026-12-26" });
    await ask(long, checkOf(60));
    expect(
      await screen.findByRole("button", { name: /^Try Sat\s26\sDec, same times$/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Make it/ })).not.toBeInTheDocument();
  });

  it("never says yes to a time that has begun, and does not ask the engine", async () => {
    vi.setSystemTime(new Date("2026-12-19T18:01+09:00"));
    const { checkShift } = await ask(checkOf(20));
    expect(await screen.findByText("Too late")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add this shift" })).not.toBeInTheDocument();
    expect(checkShift).not.toHaveBeenCalled();
  });
});
