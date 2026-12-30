import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WAIT_MS } from "@/components/check/use-check";
import { UserContext } from "@/components/frame/user";
import { SheetsProvider, useSheets } from "@/components/sheets";
import type { ApiClient, Branch, Job, LimitSettings, Shift, ShiftInput, User } from "@/lib/api";
import { useQuery } from "@/lib/query";
import { shiftsKey, useShiftMutations } from "@/lib/shifts";

import { checkOf, renderApp } from "../render";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  usePathname: () => "/home",
}));
vi.mock("@/components/town/town", () => ({
  useDoor: () => {},
  useTown: () => ({ go: () => {} }),
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const savedOf = (input: ShiftInput) =>
  ({ ...input, id: "s9", endsNextDay: false, workedMinutes: 300, note: "" }) as Shift;

function Street() {
  const { openShift, openCheck } = useSheets();
  const { create } = useShiftMutations();
  const other = { jobId: "j1", date: "2026-12-20", start: "09:00", end: "12:00" };
  return (
    <>
      <button onClick={() => openShift()}>add</button>
      <button onClick={() => openCheck()}>check</button>
      <button onClick={() => void create(other)}>save another</button>
    </>
  );
}

/** An API that answers a save only when the test says so. */
function slowApi() {
  const saves: { input: ShiftInput; done: (error?: unknown) => void }[] = [];
  const api = {
    me: async () => ({ permitStatus: "comprehensive", timezone: "Asia/Tokyo" }) as User,
    getLimits: async () => ({ mode: "safe" }) as LimitSettings,
    listJobs: async () => [{ id: "j1", name: "Ramen shop", color: "#c2410c" } as Job],
    listBranches: async () => [],
    listShifts: async () => [],
    calendar: async () => ({ days: [], over: [] }),
    checkShift: vi.fn(async () => checkOf(20)),
    createShift: (input: ShiftInput) =>
      new Promise<Shift>((resolve, reject) =>
        saves.push({
          input,
          done: (error) => (error ? reject(error) : resolve(savedOf(input))),
        }),
      ),
  } satisfies Partial<ApiClient>;
  return { api, saves };
}

const settled = () => act(() => new Promise((r) => setTimeout(r, 80)));
const press = async (name: string | RegExp) => {
  const key = await screen.findByRole("button", { name });
  await waitFor(() => expect(key).toBeEnabled());
  await userEvent.click(key);
};

/** The answer to "Close without saving?"; the sheet has a key of the same name. */
async function closeAnyway() {
  const question = (await screen.findByText("Close without saving?")).parentElement!;
  await userEvent.click(within(question).getByRole("button", { name: "Close" }));
}

async function setEnd(time: string) {
  const end = await screen.findByRole("textbox", { name: /^End/ });
  await userEvent.clear(end);
  await userEvent.type(end, time);
}

describe("while a shift is still being saved", () => {
  let slow: ReturnType<typeof slowApi>;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:00+09:00") });
    slow = slowApi();
    renderApp(
      <UserContext.Provider value={{ permitStatus: "comprehensive" } as User}>
        <SheetsProvider today="2026-12-18">
          <Street />
        </SheetsProvider>
      </UserContext.Provider>,
      slow.api,
    );
    await press("add");
    await setEnd("21:00");
    await press("Add this shift");
    await waitFor(() => expect(slow.saves).toHaveLength(1));
  });
  afterEach(async () => {
    cleanup();
    await settled();
    vi.useRealTimers();
  });
  const fail = () => act(async () => slow.saves[0]!.done(new TypeError("Failed to fetch")));

  it("a failure opens the form again with everything that was in it", async () => {
    await fail();
    expect(await screen.findByText("We don't know if this was saved.")).toBeInTheDocument();
    expect(screen.getByLabelText("End")).toHaveValue("21:00");
  });

  it("a failure leaves alone what the student is writing now, and comes back after it", async () => {
    await press("add");
    await setEnd("23:30");
    await fail();
    expect(
      await screen.findByText(/^We don't know if this was saved: Fri\s18\sDec, 17:00–21:00/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("End")).toHaveValue("23:30");
    expect(screen.queryByText("We don't know if this was saved.")).toBeNull();

    await userEvent.keyboard("{Escape}");
    await closeAnyway();
    expect(await screen.findByText("We don't know if this was saved.")).toBeInTheDocument();
    expect(screen.getByLabelText("End")).toHaveValue("21:00");
  });

  it("the message leads back to the failed shift, but asks before it closes anything", async () => {
    await press("add");
    await setEnd("23:30");
    await fail();
    await userEvent.click(await screen.findByRole("button", { name: "Open it", hidden: true }));
    await closeAnyway();
    await waitFor(() => expect(screen.getByLabelText("End")).toHaveValue("21:00"));
  });

  it("a failure does not take the place of a check", async () => {
    await press("check");
    await fail();
    expect(await screen.findByText(/^We don't know if this was saved: /)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Can I take this shift?" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(await screen.findByText("We don't know if this was saved.")).toBeInTheDocument();
  });

  it("no answer is given that does not count it, and then the right one", async () => {
    await press("check");
    await press("Check these times");
    await act(() => new Promise((r) => setTimeout(r, WAIT_MS + 100)));
    expect(screen.queryByText("Yes")).toBeNull();
    expect(screen.getAllByText("Checking...")[0]).toBeInTheDocument();
    slow.api.checkShift.mockResolvedValue(checkOf(121));
    await act(async () => slow.saves[0]!.done());
    expect(await screen.findByText("No")).toBeInTheDocument();
  });

  it("an answer that stands when a save begins goes, and is asked for again", async () => {
    await act(async () => slow.saves[0]!.done());
    await press("check");
    await press("Check these times");
    await screen.findByText("Yes");
    act(() => screen.getByText("save another").click());
    await waitFor(() => expect(screen.queryByText("Yes")).toBeNull());
    slow.api.checkShift.mockResolvedValue(checkOf(121));
    await act(async () => slow.saves[1]!.done());
    expect(await screen.findByText("No")).toBeInTheDocument();
  });
});

describe("adding a shift right after the answer", () => {
  let slow: ReturnType<typeof slowApi>;
  const jobs = [
    { id: "j1", name: "Ramen shop", color: "#c2410c" },
    { id: "j2", name: "Konbini", color: "#0f766e" },
  ] as Job[];
  const branches = [
    { id: "b1", jobId: "j2", name: "Shinjuku" },
    { id: "b2", jobId: "j2", name: "Shibuya" },
  ] as Branch[];
  const ask = async (extra: Partial<ApiClient> = {}) => {
    slow = slowApi();
    Object.assign(slow.api, extra);
    renderApp(
      <UserContext.Provider value={{ permitStatus: "comprehensive" } as User}>
        <SheetsProvider today="2026-12-18">
          <Street />
        </SheetsProvider>
      </UserContext.Provider>,
      slow.api,
    );
    await press("check");
    await press("Check these times");
  };
  const twoJobs = {
    listJobs: async () => jobs,
    listBranches: async (jobId: string) => (jobId === "j2" ? branches : []),
  };
  const dialog = () => screen.getByRole("dialog", { name: "Can I take this shift?" });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:00+09:00") });
  });
  afterEach(async () => {
    cleanup();
    await settled();
    vi.useRealTimers();
  });

  it("asks only for the job and its branch, in the same place, and adds once", async () => {
    await ask(twoJobs);
    await press("Add this shift");
    expect(screen.getByText("Which job?").parentElement).toHaveFocus();
    expect(screen.getByText("シフトに入れます")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Ramen shop" })).toBeChecked();
    expect(slow.saves).toHaveLength(0);

    await userEvent.click(screen.getByRole("radio", { name: "Konbini" }));
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Branch" }), "b2");
    await press("Add this shift");
    expect(slow.saves).toHaveLength(1);
    expect(slow.saves[0]!.input).toMatchObject({
      jobId: "j2",
      branchId: "b2",
      date: "2026-12-18",
      start: "17:00",
      end: "22:00",
    });
    // The answer that it is added on stays, and nothing can be pressed twice.
    expect(within(dialog()).getByText("シフトに入れます")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Adding$/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    const asked = slow.api.checkShift.mock.calls.length;
    await act(async () => slow.saves[0]!.done());
    // The rice ball is handed over first.
    const added = /^Added: Fri\s18\sDec, 17:00–22:00/;
    expect(await screen.findByText(added, {}, { timeout: 4000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(slow.saves).toHaveLength(1);
    // The added shift is not asked about once more: it would be in its own way.
    expect(slow.api.checkShift.mock.calls).toHaveLength(asked);
  });

  it("adds at once when there is one job without a choice of branches", async () => {
    await ask();
    await press("Add this shift");
    expect(screen.queryByText("Which job?")).toBeNull();
    expect(slow.saves[0]!.input).toMatchObject({ jobId: "j1", start: "17:00", end: "22:00" });
  });

  it("keeps the day and the times as they are while the shift is being saved", async () => {
    await ask();
    await press("Add this shift");
    expect(slow.saves).toHaveLength(1);
    expect(screen.getByRole("button", { name: "End: 30 minutes later" })).toBeDisabled();
    await act(async () => slow.saves[0]!.done());
  });

  it("does not add without a word when the branches could not be loaded", async () => {
    const listBranches = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue(branches);
    await ask({ listBranches });
    await press("Add this shift");
    expect(slow.saves).toHaveLength(0);
    expect(screen.getByText(/^The branches could not be loaded\./)).toBeInTheDocument();
    await press("Try again");
    expect(await screen.findByRole("combobox", { name: "Branch" })).toBeInTheDocument();
    expect(screen.queryByText(/^The branches could not be loaded\./)).toBeNull();
  });

  it("a risky shift always takes a second step, which names the risk", async () => {
    await ask({ checkShift: async () => checkOf(80) });
    await press("Add it anyway, it uses your buffer");
    expect(slow.saves).toHaveLength(0);
    expect(screen.getByText("Which job?")).toBeInTheDocument();
    expect(screen.getByText("要注意")).toBeInTheDocument();
    await press("Add it anyway, it uses your buffer");
    expect(slow.saves).toHaveLength(1);
  });

  it("changing the times leads back to checking", async () => {
    await ask(twoJobs);
    await press("Add this shift");
    await press("Change the times");
    expect(screen.queryByText("Which job?")).toBeNull();
    await setEnd("23:00");
    await userEvent.tab();
    await press("Add this shift");
    await press("Add this shift");
    expect(slow.saves[0]!.input).toMatchObject({ end: "23:00" });
  });

  it("a failed save keeps the check open with everything, and says why", async () => {
    await ask(twoJobs);
    await press("Add this shift");
    await userEvent.click(screen.getByRole("radio", { name: "Konbini" }));
    await press("Add this shift");
    await act(async () => slow.saves[0]!.done(new TypeError("Failed to fetch")));
    const alert = await within(dialog()).findByRole("alert");
    expect(alert).toHaveTextContent("We don't know if this was saved.");
    expect(alert).toHaveTextContent("Look in your calendar before you try again.");
    expect(screen.getByRole("radio", { name: "Konbini" })).toBeChecked();
    await press("Add this shift");
    expect(slow.saves).toHaveLength(2);
    expect(slow.saves[1]!.input).toEqual(slow.saves[0]!.input);
  });
});

describe("after a shift has changed", () => {
  const input: ShiftInput = { jobId: "j1", date: "2026-12-19", start: "17:00", end: "22:00" };
  function Hours() {
    useQuery("status", (api) => api.status());
    useQuery("calendar:a:b", (api) => api.calendar("a", "b"));
    useQuery(shiftsKey("2026-12-14", "2026-12-20"), (api) => api.listShifts("a", "b"));
    const { create, update, remove } = useShiftMutations();
    const shift = savedOf(input);
    return (
      <>
        <button onClick={() => void create(input).catch(() => {})}>create</button>
        <button onClick={() => void update(shift, input).catch(() => {})}>update</button>
        <button onClick={() => void remove(shift).catch(() => {})}>remove</button>
      </>
    );
  }

  it.each([
    ["create", true],
    ["update", true],
    ["remove", true],
    ["create", false],
  ])("%s (works: %s): hours, calendar and shifts are asked again", async (key, works) => {
    const change = async () => {
      if (!works) throw new TypeError("offline");
      return savedOf(input);
    };
    const asks = {
      status: vi.fn(async () => ({}) as never),
      calendar: vi.fn(async () => ({ days: [], over: [] })),
      listShifts: vi.fn(async () => []),
    };
    renderApp(<Hours />, {
      ...asks,
      createShift: change,
      updateShift: change,
      deleteShift: async () => void (await change()),
    });
    await settled();
    for (const ask of Object.values(asks)) expect(ask).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: key }));
    await settled();
    for (const ask of Object.values(asks)) expect(ask).toHaveBeenCalledTimes(2);
  });
});
