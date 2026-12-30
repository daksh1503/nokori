import { act, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useDays } from "@/components/calendar/use-days";
import type { ApiClient, CalendarRange, Shift, ShiftInput } from "@/lib/api";
import { addDays, daysBetween } from "@/lib/dates";
import { useShiftMutations } from "@/lib/shifts";
import { renderApp } from "@/tests/render";

/** More weeks are asked for, and their answer does not come: the first ones are still shown. */
const wide = { answer: async () => {} };
/** How the hours of every range are answered after the change. */
const all = { answer: async () => {} };
let worked = 0;

const api = {
  calendar: async (from: string, to: string) => {
    await all.answer();
    if (to > "2027-02-01") await wide.answer();
    const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => ({
      date: addDays(from, i),
      minutes: worked,
      left: { binding: { remainingMinutes: 600 - worked } },
    }));
    return { days, over: [] } as unknown as CalendarRange;
  },
  listShifts: async () => [],
  createShift: async (input: ShiftInput) => {
    worked = 300;
    return { ...input, id: "a" } as unknown as Shift;
  },
} as unknown as Partial<ApiClient>;

function Days() {
  const [to, setTo] = useState("2027-01-31");
  const { loaded, freshness } = useDays({ from: "2026-12-21", to }, "2026-12-28");
  const { create } = useShiftMutations();
  const left = loaded?.calendar.days.find((d) => d.date === "2026-12-29")?.left;
  const shift = { jobId: "j", date: "2026-12-29", start: "17:00", end: "22:00" } as ShiftInput;
  return (
    <>
      <p role="status">{`${freshness} ${left?.binding.remainingMinutes ?? "no amount"}`}</p>
      <button onClick={() => setTo("2027-02-28")}>later</button>
      <button onClick={() => void create(shift)}>add</button>
    </>
  );
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const shown = () => screen.getByRole("status").textContent;
const press = (name: string) => act(() => screen.getByRole("button", { name }).click());

describe("hours that change while more weeks are asked for", () => {
  afterEach(() => {
    vi.useRealTimers();
    worked = 0;
    all.answer = wide.answer = async () => {};
  });

  const open = async () => {
    vi.useFakeTimers();
    renderApp(<Days />, api);
    await pass(50);
    expect(shown()).toBe("known 600");
  };

  it("shows the first weeks while the others load, and the new hours after a change", async () => {
    wide.answer = () => new Promise((r) => setTimeout(r, 15_000));
    await open();
    await press("later");
    await pass(1000);
    expect(shown()).toBe("known 600");
    await press("add");
    await pass(3000);
    expect(shown()).toBe("counting no amount");
    await pass(15_000);
    expect(shown()).toBe("known 300");
  });

  it("does not show the old hours either when the other weeks fail", async () => {
    wide.answer = () => Promise.reject(new TypeError("offline"));
    await open();
    await press("later");
    await pass(1000);
    await press("add");
    await pass(3000);
    expect(shown()).toBe("old no amount");
  });

  // The shifts come back at once: the new shift is there, but the hours are still the old ones.
  it.each([
    ["do not come", () => Promise.reject(new TypeError("offline"))],
    ["take long", () => new Promise<void>((r) => setTimeout(r, 15_000))],
  ])("keeps old hours old in more weeks when the new ones %s", async (_, answer) => {
    await open();
    all.answer = answer;
    await press("add");
    await pass(3000);
    expect(shown()).toMatch(/no amount/);
    await press("later");
    await pass(3000);
    expect(shown()).toMatch(/no amount/);
  });

  it("keeps the new hours while more weeks load after a change that is through", async () => {
    await open();
    await press("add");
    await pass(3000);
    expect(shown()).toBe("known 300");
    all.answer = () => new Promise((r) => setTimeout(r, 15_000));
    await press("later");
    await pass(3000);
    expect(shown()).toBe("known 300");
  });
});
