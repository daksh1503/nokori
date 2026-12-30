import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FixList, useFix } from "@/components/calendar/fix";
import { FixBanner } from "@/components/calendar/fix-banner";
import type { ApiClient, FixOption, Job, Meter, OverStretch, Shift } from "@/lib/api";

import { renderApp } from "../render";

const openShift = vi.fn();
const removeShift = vi.fn(async () => {});
vi.mock("@/components/sheets", () => ({ useSheets: () => ({ openShift, removeShift }) }));
beforeEach(() => vi.clearAllMocks());

const meter = (used: number): Meter => ({
  rule: "class_window_cap",
  capMinutes: 1680,
  usedMinutes: used,
  remainingMinutes: 1680 - used,
  bufferLeftMinutes: 1590 - used,
  status: used > 1680 ? "over" : used >= 1590 ? "caution" : "ok",
});
const stretch = (used: number, worstFrom: string, worstTo: string): OverStretch => ({
  from: worstFrom,
  to: worstTo,
  worst: meter(used),
  worstFrom,
  worstTo,
});
const jobs = [{ id: "j1", name: "Konbini", color: "#0F766E" }] as Job[];
const shift = (id: string, date: string) =>
  ({ id, jobId: "j1", date, start: "17:00", end: "22:00", endsNextDay: false }) as Shift;

describe("the shifts that could go", () => {
  const show = (options: FixOption[], shifts: Shift[]) =>
    renderApp(<FixList from="2027-01-04" to="2027-01-10" jobs={jobs} />, {
      fixOptions: async () => options,
      listShifts: async () => shifts,
    } as Partial<ApiClient>);

  it("says what removing each one does, in date order, and marks none as the best", async () => {
    show(
      [
        { shiftId: "b", clears: true, stillOver: [] },
        { shiftId: "a", clears: false, stillOver: [stretch(1800, "2027-01-05", "2027-01-11")] },
      ],
      [shift("b", "2027-01-08"), shift("a", "2027-01-05")],
    );
    await screen.findByText("Back under the limit without it.");
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Tue, Jan 5, 17:00–22:00");
    expect(rows[0]).toHaveTextContent("Still 2h over without it, Jan 5 – 11.");
    expect(rows[1]).toHaveTextContent("Fri, Jan 8, 17:00–22:00");
    const buttons = screen.getAllByRole("button", { name: /^Remove/ });
    expect(buttons[0]!.className).toBe(buttons[1]!.className);
    expect(screen.queryByText(/recommend|best/i)).toBeNull();
  });

  it("asks before removing", async () => {
    const s = shift("a", "2027-01-05");
    show([{ shiftId: "a", clears: true, stillOver: [] }], [s]);
    const remove = { name: "Remove Konbini, Tue, Jan 5, 17:00–22:00" };
    await userEvent.click(await screen.findByRole("button", remove));
    expect(removeShift).not.toHaveBeenCalled();
    const ask = screen.getByRole("group", { name: `${remove.name}?` });
    await userEvent.click(within(ask).getByRole("button", { name: "Keep" }));
    expect(removeShift).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", remove)).toHaveFocus());

    await userEvent.click(screen.getByRole("button", remove));
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(removeShift).toHaveBeenCalledExactlyOnceWith(s);
  });

  it("never shows an old answer while a shift is being removed", async () => {
    let done = () => {};
    removeShift.mockImplementationOnce(() => new Promise<void>((r) => (done = r)));
    show(
      [
        { shiftId: "a", clears: true, stillOver: [] },
        { shiftId: "b", clears: true, stillOver: [] },
      ],
      [shift("a", "2027-01-05"), shift("b", "2027-01-08")],
    );
    await userEvent.click((await screen.findAllByRole("button", { name: /^Remove/ }))[0]!);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByText("Back under the limit without it.")).toBeNull();
    expect(screen.getAllByText("Checking…")).toHaveLength(2);
    await act(async () => done());
    expect(screen.getAllByText("Back under the limit without it.")).toHaveLength(2);
  });

  it("says so when every shift has already started", async () => {
    show([], [shift("a", "2027-01-05")]);
    expect(await screen.findByText(/^Every shift in these days has already/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("following the days being fixed", () => {
  function Banner({ end }: { end: string }) {
    const fix = useFix(end);
    return (
      <FixBanner view={fix.view} fixed={fix.wasOff} onClose={() => {}}>
        <p>the list</p>
      </FixBanner>
    );
  }
  /** `used`: what the 7 days ending on Jan 10 hold; `over`: every stretch near them. */
  function start(first: { used: number; over: OverStretch[] }) {
    let now = first;
    const { cache } = renderApp(<Banner end="2027-01-10" />, {
      status: async () => ({
        outlook: [
          {
            date: "2027-01-10",
            windowStart: "2027-01-04",
            window: meter(now.used),
            binding: meter(now.used),
          },
        ],
      }),
      calendar: async () => ({ days: [], over: now.over }),
    } as unknown as Partial<ApiClient>);
    return async (next: typeof first) => {
      now = next;
      await act(async () => cache.invalidate("status", "calendar"));
    };
  }
  const heading = () => screen.findByRole("status");

  it("names the exact days that are over, one minute over included", async () => {
    start({ used: 1681, over: [stretch(1681, "2027-01-04", "2027-01-10")] });
    expect(await heading()).toHaveTextContent("Jan 4 – 10 is 1m over. 28h 1m of 28h.");
    expect(screen.getByText("the list")).toBeVisible();
  });

  it("is fixed only when nothing in the stretch is over any more", async () => {
    const whole = { ...stretch(1800, "2027-01-04", "2027-01-10"), to: "2027-01-13" };
    const change = start({ used: 1800, over: [whole] });
    await heading();
    await change({ used: 1680, over: [stretch(1740, "2027-01-07", "2027-01-13")] });
    expect(await heading()).toHaveTextContent("Jan 7 – 13 is 1h over.");
    await change({ used: 1500, over: [] });
    expect(await heading()).toHaveTextContent("Fixed: Jan 4 – 10 is safe.");
    expect(screen.queryByText("the list")).toBeNull();
    // Undo puts it back.
    await change({ used: 1800, over: [whole] });
    expect(await heading()).toHaveTextContent("Jan 4 – 10 is 2h over.");
  });

  it("exactly at the limit is under it, but inside the buffer", async () => {
    start({ used: 1680, over: [] });
    expect(await heading()).toHaveTextContent("Jan 4 – 10 is under the limit.");
  });

  it("does not blame a healthy week for its neighbour", async () => {
    start({ used: 600, over: [stretch(1800, "2027-01-08", "2027-01-14")] });
    expect(await heading()).toHaveTextContent("Jan 4 – 10 is clear.");
  });
});
