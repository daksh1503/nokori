import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UserContext } from "@/components/frame/user";
import { Home } from "@/components/home/home";
import type {
  ApiClient,
  CalendarRange,
  DashboardStatus,
  HoursLeft,
  Job,
  Meter,
  OverStretch,
  Shift,
  User,
} from "@/lib/api";

import { renderApp, windowOf } from "../render";

vi.mock("@/components/town/town", () => ({
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
  useDoor: () => {},
}));
vi.mock("@/components/sheets", () => ({
  useSheets: () => ({ openBoard() {}, openCheck() {}, openShift() {}, lastChange: null }),
}));

const TODAY = "2026-12-28";
const meter = (usedMinutes: number): Meter => ({
  rule: "class_window_cap",
  capMinutes: 1680,
  usedMinutes,
  remainingMinutes: 1680 - usedMinutes,
  bufferLeftMinutes: 1590 - usedMinutes,
  status: usedMinutes > 1680 ? "over" : "ok",
});
const leftWith = (used: number, date = TODAY): HoursLeft => ({
  date,
  windowStart: "2026-12-22",
  windowEnd: "2026-12-28",
  binding: meter(used),
});
const statusWith = (used: number): DashboardStatus => ({
  date: TODAY,
  mode: "safe",
  safetyBufferMinutes: 90,
  today: leftWith(used),
  upcoming: leftWith(used),
  currentWindow: windowOf(used),
  busiest: windowOf(1500, "2027-01-04", "2027-01-10"),
  next7: [],
  alerts: [],
  over: [],
  outlook: [],
});
const shiftOn = (date: string) =>
  ({
    id: date,
    jobId: "j1",
    date,
    start: "17:00",
    end: "22:00",
    endsNextDay: false,
    startAt: `${date}T17:00:00+09:00`,
    endAt: `${date}T22:00:00+09:00`,
  }) as Shift;
const overOn = (worstFrom: string, worstTo: string, used: number): OverStretch => ({
  from: worstFrom,
  to: worstTo,
  worst: meter(used),
  worstFrom,
  worstTo,
});
const calendarWith = (...over: OverStretch[]): CalendarRange => ({
  days: [
    { date: TODAY, kind: "class", minutes: 0, status: "ok", left: leftWith(1680) },
    {
      date: "2026-12-29",
      kind: "class",
      minutes: 0,
      status: "ok",
      left: leftWith(600, "2026-12-29"),
    },
  ],
  over,
});
const ramen = { id: "j1", name: "Ramen shop", color: "#c2410c", archived: false } as Job;

type Setup = Partial<ApiClient> & { permitStatus?: User["permitStatus"] };

function openHome({ permitStatus = "comprehensive", ...api }: Setup = {}) {
  return renderApp(
    <UserContext.Provider value={{ permitStatus, timezone: "Asia/Tokyo" } as User}>
      <Home />
    </UserContext.Provider>,
    {
      status: async () => statusWith(780),
      calendar: async () => calendarWith(),
      listShifts: async () => [shiftOn("2026-12-30")],
      listJobs: async () => [ramen],
      ...api,
    },
  );
}

const strongButtons = () =>
  [...document.querySelectorAll(".btn-primary, .btn-danger")].map((e) => e.textContent);
const AN_AMOUNT = /\d+h/;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-28T22:40+09:00") });
});
afterEach(() => vi.useRealTimers());

describe("when the hours cannot be loaded again", () => {
  it.each(["status", "calendar", "listShifts", "listJobs"] as const)(
    "shows no old amount after %s fails, nor while it asks again",
    async (broken) => {
      let answer: "works" | "fails" | "waits" = "works";
      const good = {
        status: async () => statusWith(780),
        calendar: async () => calendarWith(),
        listShifts: async () => [shiftOn("2026-12-30")],
        listJobs: async () => [ramen],
      };
      const whenAsked = async () => {
        if (answer === "fails") throw new Error("500");
        if (answer === "waits") await new Promise(() => {});
        return good[broken]();
      };
      const { cache } = openHome({ [broken]: whenAsked });
      expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
      expect(await screen.findByText("13h 30m left today")).toBeInTheDocument();

      answer = "fails";
      await act(async () => cache.invalidate("status", "calendar", "shifts", "jobs"));
      expect(await screen.findByRole("alert")).toHaveTextContent(/may be out of date/);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Hours not loaded");
      expect(document.body.textContent).not.toMatch(AN_AMOUNT);
      expect(strongButtons()).toEqual([]);

      answer = "waits";
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Hours not loaded");
      expect(document.body.textContent).not.toMatch(AN_AMOUNT);

      answer = "works";
      await act(async () => cache.invalidate("status", "calendar", "shifts", "jobs"));
      expect(await screen.findByText("13h 30m left today")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );
});

it("shows no old amount while new hours take long to come", async () => {
  let answerNow: (status: DashboardStatus) => void = () => {};
  let isSlow = false;
  const { cache } = openHome({
    status: () =>
      isSlow
        ? new Promise<DashboardStatus>((resolve) => (answerNow = resolve))
        : Promise.resolve(statusWith(780)),
  });
  expect(await screen.findByText("13h 30m left today")).toBeInTheDocument();

  isSlow = true;
  act(() => cache.invalidate("status"));
  // a quick answer must not make the page blink
  expect(screen.getByText("13h 30m left today")).toBeInTheDocument();
  expect(await screen.findByText("Counting again", {}, { timeout: 3000 })).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(AN_AMOUNT);

  await act(async () => answerNow(statusWith(1080)));
  expect(await screen.findByText("8h 30m left today")).toBeInTheDocument();
});

describe("one strong button at a time", () => {
  const coming = overOn("2026-12-29", "2027-01-04", 1740);
  it.each<[string, Setup, string]>([
    ["nothing wrong", {}, "Can I take a shift?"],
    ["a week to fix", { calendar: async () => calendarWith(coming) }, "Fix"],
    [
      "two weeks to fix",
      { calendar: async () => calendarWith(coming, overOn("2026-12-30", "2027-01-05", 1700)) },
      "Fix",
    ],
    ["no shifts", { listShifts: async () => [] }, "Add a shift"],
    ["no jobs", { listJobs: async () => [] }, "Add a job"],
    [
      "no permit and a week over the limit",
      { permitStatus: "none", calendar: async () => calendarWith(coming) },
      "Go to my permit",
    ],
  ])("%s", async (_, setup, button) => {
    openHome(setup);
    await screen.findByText("What do the rice balls mean?");
    expect(strongButtons()).toEqual([button]);
  });
});

it("names the limit of the busiest 7 days", async () => {
  openHome();
  expect(await screen.findByText(/Busiest 7 days/)).toHaveTextContent(
    /4–10.Jan, 25h of 28h booked/,
  );
});

it("says once by how much today is over the limit, then the days", async () => {
  openHome({
    status: async () => statusWith(1800),
    calendar: async () => calendarWith(overOn("2026-12-22", "2026-12-28", 1800)),
    listShifts: async () => [shiftOn(TODAY)],
  });
  expect(await screen.findByText("2h over the limit")).toBe(
    screen.getByRole("heading", { level: 1 }),
  );
  expect(screen.getAllByText(/2h over the limit/)).toHaveLength(1);
  expect(screen.getByRole("listitem")).toHaveTextContent(/^22–28.Dec/);
});

it("closes the explanation with Escape and gives the focus back to the box", async () => {
  openHome();
  const box = await screen.findByRole("button", { name: /What do the rice balls mean/ });
  await userEvent.click(box);
  screen.getByRole("button", { name: "Close" }).focus();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  expect(box).toHaveFocus();
});
