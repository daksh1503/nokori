import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BoardSheet } from "@/components/board-sheet";
import { isOver, lastDayOf } from "@/components/frame/board-facts";
import { UserContext } from "@/components/frame/user";
import type { ApiClient, CalendarRange, Job, OverStretch, Shift, User } from "@/lib/api";

import { renderApp } from "../render";

vi.mock("@/components/town/town", () => ({
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const shiftOn = (date: string, start = "17:00", end = "22:00", extra: Partial<Shift> = {}) => {
  const endsNextDay = end <= start;
  return {
    id: `${date}-${start}`,
    jobId: "j1",
    branchId: null,
    date,
    start,
    end,
    endsNextDay,
    breakMinutes: 0,
    workedMinutes: 300,
    startAt: `${date}T${start}:00+09:00`,
    endAt: `${date}T23:59:00+09:00`,
    source: "manual",
    note: "",
    createdAt: "",
    updatedAt: "",
    ...extra,
  } satisfies Shift;
};

const over: OverStretch = {
  from: "2027-01-04",
  to: "2027-01-12",
  worstFrom: "2027-01-04",
  worstTo: "2027-01-10",
  worst: {
    rule: "class_window_cap",
    capMinutes: 1680,
    usedMinutes: 1740,
    remainingMinutes: -60,
    bufferLeftMinutes: -150,
    status: "over",
  },
};

describe("lastDayOf", () => {
  it.each([
    ["17:00", "22:00", "2027-01-03"],
    ["22:00", "00:00", "2027-01-03"],
    ["22:00", "00:01", "2027-01-04"],
    ["22:00", "05:00", "2027-01-04"],
  ])("%s to %s has its last hours on %s", (start, end, last) => {
    expect(lastDayOf(shiftOn("2027-01-03", start, end))).toBe(last);
  });
});

describe("isOver", () => {
  it.each([
    ["the day before", shiftOn("2027-01-03"), false],
    ["the night into it", shiftOn("2027-01-03", "22:00", "05:00"), true],
    ["until midnight before it", shiftOn("2027-01-03", "18:00", "00:00"), false],
    ["the first day", shiftOn("2027-01-04"), true],
    ["the last day of the stretch", shiftOn("2027-01-12"), true],
    ["the day after", shiftOn("2027-01-13"), false],
  ])("%s", (_, shift, expected) => {
    expect(isOver(shift, [over])).toBe(expected);
  });
});

describe("the notice board", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-28T22:40+09:00") }));
  afterEach(() => vi.useRealTimers());

  const ramen = { id: "j1", name: "Ramen shop", color: "#c2410c" } as Job;
  const open = (api: Partial<ApiClient>, permitStatus: User["permitStatus"] = "comprehensive") => {
    const onOpenShift = vi.fn();
    const { cache } = renderApp(
      <UserContext.Provider value={{ permitStatus } as User}>
        <BoardSheet
          open
          onClose={() => {}}
          today="2026-12-28"
          onAdd={() => {}}
          onCheck={() => {}}
          onOpenShift={onOpenShift}
        />
      </UserContext.Provider>,
      {
        listJobs: async () => [ramen],
        listShifts: async () => [],
        calendar: async () => ({ days: [], over: [] }),
        ...api,
      },
    );
    return Object.assign(onOpenShift, { cache });
  };

  it("names what is over the limit once, with Fix, and marks the slips", async () => {
    const shift = shiftOn("2027-01-05");
    const onOpenShift = open({
      listShifts: async (from) => (from === "2026-12-28" ? [shift, shiftOn("2026-12-30")] : []),
      calendar: async () => ({ days: [], over: [over] }),
    });
    const fix = await screen.findByRole("link", { name: /^Fix 4–10.Jan$/ });
    expect(fix).toHaveAttribute("href", "/calendar?fix=2027-01-04&to=2027-01-10");
    expect(screen.getAllByText("1h over the limit")).toHaveLength(1);
    const slip = screen.getByRole("button", { name: /Over the limit$/ });
    expect(slip).toHaveAccessibleName(
      /^Tue\s5\sJan 17:00–22:00 Ramen shop 5h\sof\swork Over the limit$/,
    );
    await userEvent.click(slip);
    expect(onOpenShift).toHaveBeenCalledWith(shift);
  });

  it("names a stretch whose shifts are all worked, without Fix", async () => {
    const past = { ...over, from: "2026-12-22", to: "2026-12-28" };
    open({
      listShifts: async (from) => (from === "2026-12-28" ? [shiftOn("2027-01-05")] : []),
      calendar: async () => ({
        days: [],
        over: [{ ...past, worstFrom: past.from, worstTo: past.to }],
      }),
    });
    expect(await screen.findByText("1h over the limit")).toBeInTheDocument();
    expect(screen.getByText(/^These shifts are already worked/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Fix/ })).toBeNull();
  });

  it("a shift that is still being saved cannot be opened yet", async () => {
    const pending = shiftOn("2027-01-05", "17:00", "22:00", { id: "pending-1", workedMinutes: 0 });
    const onOpenShift = open({
      listShifts: async (from) => (from === "2026-12-28" ? [pending] : []),
    });
    const slip = await screen.findByRole("button", { name: /17:00–22:00/ });
    expect(slip).toBeDisabled();
    await userEvent.click(slip);
    expect(onOpenShift).not.toHaveBeenCalled();
  });

  it("without a job says that a job comes first, with the way there", async () => {
    open({ listJobs: async () => [] });
    expect(await screen.findByText("Add your job first")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a job" })).toHaveAttribute(
      "href",
      "/settings#jobs",
    );
  });

  it("says so when it could not check the shifts against the limit", async () => {
    open({
      listShifts: async (from) => (from === "2026-12-28" ? [shiftOn("2027-01-05")] : []),
      calendar: () => Promise.reject(new TypeError("offline")),
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not check these shifts/);
    expect(screen.getByText("Ramen shop")).toBeInTheDocument();
  });

  it("keeps the slips but no old word about the limit while it is counted again", async () => {
    let answerNow: (range: CalendarRange) => void = () => {};
    let isSlow = false;
    const { cache } = open({
      listShifts: async (from) => (from === "2026-12-28" ? [shiftOn("2027-01-05")] : []),
      calendar: () =>
        isSlow
          ? new Promise((resolve) => (answerNow = resolve))
          : Promise.resolve({ days: [], over: [over] }),
    });
    expect(await screen.findByText("1h over the limit")).toBeInTheDocument();
    isSlow = true;
    act(() => cache.invalidate("calendar"));
    expect(await screen.findByText("Counting again", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/over the limit/i);
    expect(screen.getByText("Ramen shop")).toBeInTheDocument();

    await act(async () => answerNow({ days: [], over: [over] }));
    expect(await screen.findByText("1h over the limit")).toBeInTheDocument();
    expect(screen.queryByText("Counting again")).toBeNull();
  });

  it("says when there are more shifts than it shows", async () => {
    open({
      listShifts: async (from) => [shiftOn(from === "2026-12-28" ? "2027-01-05" : "2027-03-09")],
    });
    expect(await screen.findByText(/You have more shifts after 27.Feb/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the calendar" })).toHaveAttribute(
      "href",
      "/calendar?date=2027-03-09",
    );
  });

  it("empty: says so, and still lets the student add a shift", async () => {
    open({}, "none");
    expect(await screen.findByText("No coming shifts yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a shift" })).toBeEnabled();
    expect(screen.getByText("No work permit yet")).toBeInTheDocument();
  });

  it("shows an error with a way to try again when the shifts do not load", async () => {
    const listShifts = vi.fn(() => Promise.reject(new TypeError("offline")));
    open({ listShifts });
    const before = await screen.findByRole("alert").then(() => listShifts.mock.calls.length);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(listShifts.mock.calls.length).toBeGreaterThan(before));
  });
});
