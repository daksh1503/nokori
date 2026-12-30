import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DayHours } from "@/components/calendar/hours";
import { MonthGrid } from "@/components/calendar/month";
import type { CalendarData } from "@/components/calendar/shared";
import type { ApiClient, CalendarDay, Job, OverStretch, Shift } from "@/lib/api";
import { segmentsByDay } from "@/lib/calendar";
import { monthGrid } from "@/lib/dates";
import { DataProvider } from "@/lib/query";
import messages from "@/messages/en.json";

const openShift = vi.fn();
vi.mock("@/components/sheets", () => ({ useSheets: () => ({ openShift, openCheck: vi.fn() }) }));

const today = "2026-12-28";
const days = monthGrid(today);

const shift = (over: Partial<Shift>) =>
  ({
    id: "s1",
    jobId: "j1",
    branchId: null,
    date: today,
    start: "17:00",
    end: "22:00",
    endsNextDay: false,
    workedMinutes: 300,
    startAt: "",
    endAt: "",
    ...over,
  }) as Shift;

function data(shifts: Shift[], over: Partial<CalendarData> & { status?: CalendarDay[] } = {}) {
  const { status = [], ...rest } = over;
  return {
    byDate: new Map(status.map((d) => [d.date, d])),
    segments: segmentsByDay(shifts, days),
    jobs: [{ id: "j1", name: "Konbini", color: "#0F766E" } as Job],
    today,
    minute: 15 * 60,
    fixing: () => false,
    over: [],
    ...rest,
  } satisfies CalendarData;
}

const show = (ui: ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      <DataProvider api={{} as ApiClient}>{ui}</DataProvider>
    </NextIntlClientProvider>,
  );

beforeEach(() => openShift.mockClear());

describe("a day's hours", () => {
  it.each([
    ["ahead: planned", shift({}), 21 * 60, "Konbini, 17:00–22:00, 5h planned"],
    ["over: worked", shift({}), 22 * 60, "Konbini, 17:00–22:00, 5h worked"],
    [
      "a night shift says it ends the next day",
      shift({ start: "20:00", end: "01:30", endsNextDay: true }),
      0,
      "Konbini, 20:00–01:30 (next day), 5h planned, over 2 days",
    ],
    [
      "the morning after",
      shift({ date: "2026-12-27", start: "20:00", end: "01:30", endsNextDay: true }),
      0,
      "Konbini, Until 01:30, from Sun",
    ],
    [
      "not saved yet: no hours to show",
      shift({ id: "pending-1", workedMinutes: 0 }),
      0,
      "Konbini, 17:00–22:00",
    ],
  ])("%s", (_, s, minute, name) => {
    show(<DayHours date={today} data={data([s], { minute })} />);
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });

  it("adds a shift where empty time is clicked, and never on top of one", () => {
    show(<DayHours date={today} data={data([shift({})])} />);
    const sky = screen.getByRole("presentation");
    sky.getBoundingClientRect = () => ({ top: 0, height: 480 }) as DOMRect; // 20px an hour
    fireEvent.click(sky, { clientY: 180 });
    expect(openShift).toHaveBeenLastCalledWith({
      prefill: { date: today, start: "09:00", end: "13:00" },
    });
    fireEvent.click(sky, { clientY: 300 }); // 15:00: only two hours are free
    expect(openShift).toHaveBeenLastCalledWith({
      prefill: { date: today, start: "15:00", end: "17:00" },
    });
    fireEvent.click(sky, { clientY: 360 }); // 18:00: taken
    expect(openShift).toHaveBeenCalledTimes(2);
  });
});

describe("the month", () => {
  const status = (
    date: string,
    minutes: number,
    s: CalendarDay["status"],
    left: CalendarDay["left"] = null,
  ): CalendarDay => ({ date, kind: "class", minutes, status: s, left });
  const grid = (d: CalendarData, onStep = vi.fn()) =>
    show(
      <MonthGrid
        days={days}
        anchor={today}
        selected={today}
        onSelect={vi.fn()}
        onStep={onStep}
        onFlick={vi.fn()}
        data={d}
        label="December 2026"
      />,
    );

  it("names each day with its date, hours and status", () => {
    grid(
      data([shift({}), shift({ id: "s2", date: "2026-12-21" })], {
        status: [
          status("2026-12-21", 300, "ok"),
          status(today, 300, "caution"),
          status("2027-01-04", 0, "over"),
        ],
      }),
    );
    for (const name of [
      "Monday, December 21, 5h worked, On track. Konbini 17:00.",
      "Monday, December 28, 5h planned, Close to the limit. Konbini 17:00.",
      "Monday, January 4, no shifts, Over the limit",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("says in words what is only drawn: night shifts, vacation, the week being fixed", () => {
    const night = shift({ date: "2026-12-27", start: "20:00", end: "01:30", endsNextDay: true });
    grid(
      data([night], {
        status: [{ ...status(today, 90, "over"), kind: "vacation" }],
        fixing: (d) => d === today,
      }),
    );
    expect(
      screen.getByRole("button", {
        name: "Monday, December 28, 1h 30m worked, Over the limit. Konbini until 01:30, vacation day, in the week you're fixing.",
      }),
    ).toBeInTheDocument();
  });

  const leftOn = (used: number): CalendarDay["left"] => ({
    date: today,
    windowStart: "2026-12-28",
    windowEnd: "2027-01-03",
    binding: {
      rule: "class_window_cap",
      capMinutes: 1680,
      usedMinutes: used,
      remainingMinutes: 1680 - used,
      bufferLeftMinutes: 1590 - used,
      status: used > 1680 ? "over" : used >= 1590 ? "caution" : "ok",
    },
  });

  it.each([
    ["room to spare", 1470, "3h 30m left", /3h 30m left\.$/],
    ["exactly the buffer", 1590, "1h 30m left", /1h 30m left, inside your buffer\.$/],
    ["exactly at the limit", 1680, "0m left", /0m left, inside your buffer\.$/],
    ["one minute over", 1681, "1m over", /1m over\.$/],
  ])("shows the hours left on a coming day: %s", (_, used, text, name) => {
    grid(data([], { status: [status(today, 0, "ok", leftOn(used))] }));
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });

  it("shows hours left only on the days the API gives them for", () => {
    grid(
      data([], {
        status: [status("2026-12-27", 0, "ok"), status(today, 0, "ok", leftOn(1470))],
      }),
    );
    expect(screen.getAllByText(/ left$/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^Sunday, December 27/ })).not.toHaveTextContent(
      "left",
    );
  });

  it("names the exact days that are over in the band", () => {
    const over: OverStretch = {
      from: "2026-12-28",
      to: "2027-01-05",
      worst: leftOn(1740)!.binding,
      worstFrom: "2026-12-30",
      worstTo: "2027-01-05",
    };
    grid(
      data([], {
        status: ["28", "29", "30", "31"].map((d) => status(`2026-12-${d}`, 0, "over")),
        over: [over],
      }),
    );
    expect(screen.getByText("1h over, Dec 30 – Jan 5")).toBeInTheDocument();
  });

  it("is one stop for the Tab key, and arrows walk the days", () => {
    const onStep = vi.fn();
    grid(data([]), onStep);
    const stops = screen.getAllByRole("button").filter((b) => b.tabIndex === 0);
    expect(stops).toHaveLength(1);
    fireEvent.keyDown(stops[0]!, { key: "ArrowDown" });
    expect(onStep).toHaveBeenLastCalledWith("2027-01-04");
    fireEvent.keyDown(stops[0]!, { key: "ArrowLeft" });
    expect(onStep).toHaveBeenLastCalledWith("2026-12-27");
  });
});
