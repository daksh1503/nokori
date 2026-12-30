import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarPage } from "@/components/calendar/calendar-page";
import { UserContext } from "@/components/frame/user";
import type {
  ApiClient,
  CalendarRange,
  DateString,
  FixOption,
  Job,
  LimitSettings,
  Meter,
  OverStretch,
  Shift,
  User,
} from "@/lib/api";
import { addDays, daysBetween, todayIn } from "@/lib/dates";
import { useShiftMutations } from "@/lib/shifts";

import { renderApp } from "../render";

const link = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(link.search) }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/calendar" }));
vi.mock("@/components/town/town", () => ({
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
  useDoor: () => {},
}));
vi.mock("@/components/sheets", () => ({
  useSheets: () => {
    const { remove } = useShiftMutations();
    // as the real one: a failure is told in a message, not to the caller
    const removeShift = (s: Shift) => remove(s).catch(() => undefined);
    return { openCheck() {}, openShift() {}, removeShift, lastChange: null };
  },
}));

const ZONE = "Asia/Tokyo";
const job = { id: "j1", name: "Konbini", color: "#0F766E", archived: false } as Job;
const shiftOn = (date: DateString, start = "17:00", end = "22:00"): Shift =>
  ({
    id: date,
    jobId: "j1",
    date,
    start,
    end,
    endsNextDay: end <= start,
    workedMinutes: 300,
    startAt: `${date}T${start}:00+09:00`,
    endAt: `${end <= start ? addDays(date, 1) : date}T${end}:00+09:00`,
  }) as Shift;
const meter = (bufferLeftMinutes: number): Meter => ({
  rule: "class_window_cap",
  usedMinutes: 1590 - bufferLeftMinutes,
  capMinutes: 1680,
  remainingMinutes: bufferLeftMinutes + 90,
  bufferLeftMinutes,
  status: bufferLeftMinutes < -90 ? "over" : "ok",
});
const overOn = (from: DateString, to: DateString, minutes: number): OverStretch => ({
  from,
  to,
  worst: meter(-90 - minutes),
  worstFrom: from,
  worstTo: to,
});

/** What the server of these tests knows. */
let shifts: Shift[] = [];
let over: OverStretch[] = [];

/** As the server does it: a day that is over has no time left. */
async function calendar(from: DateString, to: DateString): Promise<CalendarRange> {
  const today = todayIn(ZONE);
  const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i));
  return {
    days: days.map((date) => ({
      date,
      kind: "class",
      minutes: 0,
      status: "ok",
      left:
        date < today
          ? null
          : { date, windowStart: addDays(date, -6), windowEnd: date, binding: meter(300) },
    })),
    over: over.filter((s) => s.from <= to && from <= s.to),
  } as CalendarRange;
}

const api = {
  calendar: vi.fn(calendar),
  listShifts: vi.fn(async (from: DateString, to: DateString) =>
    shifts.filter((s) => from <= s.date && s.date <= to),
  ),
  listJobs: async () => [job],
  listVacations: async () => [],
  getLimits: async () => ({ mode: "safe", safetyBufferMinutes: 90 }) as LimitSettings,
  status: () => new Promise(() => {}),
  fixOptions: vi.fn(async (): Promise<FixOption[]> => []),
  deleteShift: vi.fn(async (id: string) => {
    shifts = shifts.filter((s) => s.id !== id);
  }),
} as unknown as ApiClient;

const open = async (search = "") => {
  link.search = search;
  renderApp(
    <UserContext.Provider value={{ timezone: ZONE, permitStatus: "active" } as unknown as User}>
      <CalendarPage />
    </UserContext.Provider>,
    api,
  );
  await pass(10);
};
/** Dates and amounts keep together with a no-break space. */
const spaced = (name: RegExp) => new RegExp(name.source.replaceAll(" ", "\\s"));
const day = (name: RegExp) => screen.getByRole("button", { name: spaced(name) });
const press = (name: RegExp) => fireEvent.click(day(name));
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.calendar).mockImplementation(calendar);
  shifts = [];
  over = [];
});
afterEach(() => vi.useRealTimers());

describe("the calendar at midnight", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-28T23:59:30+09:00") });
    shifts = [shiftOn("2026-12-28", "20:00", "00:00")];
  });

  it("asks again, and the day that is over keeps no time left", async () => {
    await open();
    expect(day(/^Mon 28/)).toHaveAccessibleName(/today.*5h left|5h left.*today/);
    const asked = vi.mocked(api.calendar).mock.calls.length;
    await pass(61_000);
    expect(vi.mocked(api.calendar).mock.calls.length).toBeGreaterThan(asked);
    expect(day(/^Mon 28/)).not.toHaveAccessibleName(/left|today/);
    expect(day(/^Tue 29/)).toHaveAccessibleName(/5h left.*today/);
  });

  it("shows no hours of yesterday when the new ones do not come", async () => {
    await open();
    vi.mocked(api.calendar).mockRejectedValue(new Error("500"));
    await pass(61_000);
    expect(day(/^Mon 28/)).not.toHaveAccessibleName(/left/);
    expect(day(/^Tue 29/)).not.toHaveAccessibleName(/left/);
    expect(screen.getByText(/could not be loaded/)).toBeInTheDocument();
  });

  it("a shift until 00:00 leaves nothing on the next day", async () => {
    await open();
    expect(day(/^Mon 28/)).toHaveAccessibleName(/Konbini 20:00 to 00:00/);
    expect(day(/^Tue 29/)).not.toHaveAccessibleName(/night before/);
  });
});

describe("the calendar", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00+09:00") }));

  it("names a day with the words on its plate and its sign first", async () => {
    await open();
    expect(day(/^Tue 29,? 5h left/)).toBeInTheDocument();
  });

  it("moves the focus to the day that was opened, and back again", async () => {
    await open();
    press(/^Tue 29/);
    expect(screen.getByRole("heading", { name: spaced(/^Tue 29 Dec$/) })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(day(/^Tue 29/)).toHaveFocus();
  });

  it("names both of two problems that share days, and each has its own Fix", async () => {
    vi.mocked(api.fixOptions).mockResolvedValue([{ shiftId: "s", clears: true, stillOver: [] }]);
    over = [overOn("2027-01-09", "2027-01-15", 60), overOn("2027-01-13", "2027-01-19", 120)];
    await open();
    expect(screen.getByText("1h over the limit")).toBeInTheDocument();
    expect(screen.getByText("2h over the limit")).toBeInTheDocument();
    press(/^Fix 9/);
    expect(
      screen.getByRole("heading", { name: spaced(/1h over the limit ?9–15/) }),
    ).toBeInTheDocument();
  });

  it("names both problems of a day, and its Fix is for the one that decides", async () => {
    vi.mocked(api.fixOptions).mockResolvedValue([{ shiftId: "s", clears: true, stillOver: [] }]);
    over = [overOn("2027-01-03", "2027-01-09", 60), overOn("2027-01-06", "2027-01-12", 300)];
    vi.mocked(api.calendar).mockImplementation(async (from, to) => {
      const answer = await calendar(from, to);
      const left = answer.days.find((d) => d.date === "2027-01-09")?.left;
      if (left) {
        Object.assign(left, { windowStart: "2027-01-06", windowEnd: "2027-01-12" });
        left.binding = over[1]!.worst;
      }
      return answer;
    });
    await open("date=2027-01-09");
    const box = screen.getByRole("heading", { name: spaced(/^Sat 9 Jan$/) }).closest("section");
    expect(box).toHaveTextContent(spaced(/5h over the limit, 6–12 Jan/));
    expect(box).toHaveTextContent(spaced(/1h over the limit, 3–9 Jan/));
    fireEvent.click(within(box!).getByRole("button", { name: /^Fix/ }));
    expect(
      screen.getByRole("heading", { name: spaced(/5h over the limit ?6–12/) }),
    ).toBeInTheDocument();
  });
});

describe("removing a shift in Fix", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00+09:00") });
    shifts = [shiftOn("2027-01-05"), shiftOn("2027-01-08")];
    over = [overOn("2027-01-04", "2027-01-10", 60)];
    vi.mocked(api.fixOptions).mockImplementation(async () =>
      shifts.map((s) => ({ shiftId: s.id, clears: true, stillOver: [] })),
    );
  });
  const problem = () => screen.queryByText("1h over the limit");
  const otherShift = () => screen.queryByRole("button", { name: spaced(/Tue 5 Jan.*Without it/) });

  it("offers no second shift until the new answer is here", async () => {
    await open("fix=2027-01-04");
    press(/Fri 8 Jan.*Without it/);
    let answer: () => void = () => {};
    const isAnswered = new Promise<void>((go) => (answer = go));
    vi.mocked(api.calendar).mockImplementation((from, to) =>
      isAnswered.then(() => calendar(from, to)),
    );
    over = [];
    press(/^Remove shift/);
    for (const ms of [10, 500, 2000]) {
      await pass(ms);
      expect(screen.getAllByText("Removing…").length).toBeGreaterThan(0);
      expect(problem()).toBeNull();
      expect(otherShift()).toBeNull();
    }
    answer();
    await pass(10);
    expect(screen.getByText(/is under the limit now/)).toBeInTheDocument();
  });

  it("does not call days fine that are still over for another reason", async () => {
    await open("fix=2027-01-04");
    press(/Fri 8 Jan.*Without it/);
    over = [overOn("2027-01-10", "2027-01-16", 120)];
    press(/^Remove shift/);
    await pass(10);
    expect(screen.queryByText(/is under the limit now/)).toBeNull();
    expect(
      screen.getByRole("heading", { name: spaced(/Still 2h over the limit, 10–16 Jan/) }),
    ).toBeInTheDocument();
    press(/^Fix.*10–16 Jan/);
    await pass(10);
    over = [];
    press(/Tue 5 Jan.*Without it/);
    press(/^Remove shift/);
    await pass(10);
    expect(screen.getByRole("heading", { name: /is under the limit now/ })).toBeInTheDocument();
  });

  it("comes back to the choice when the shift could not be removed", async () => {
    vi.mocked(api.deleteShift).mockRejectedValueOnce(new Error("500"));
    await open("fix=2027-01-04");
    press(/Fri 8 Jan.*Without it/);
    press(/^Remove shift/);
    await pass(10);
    expect(problem()).not.toBeNull();
    expect(otherShift()).not.toBeNull();
  });

  it("says how many more problems would stay", async () => {
    const still = [overOn("2027-01-04", "2027-01-10", 30), overOn("2027-01-06", "2027-01-12", 60)];
    vi.mocked(api.fixOptions).mockResolvedValue([
      { shiftId: "2027-01-05", clears: false, stillOver: [...still, still[1]!] },
    ]);
    await open("fix=2027-01-04");
    expect(day(/still 30m over the limit, 4–10 Jan and 2 more/)).toBeInTheDocument();
  });
});
