import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hoursIf } from "@/components/calendar/use-days";
import type { CalendarRange } from "@/lib/api";
import { useFreshness } from "@/lib/use-slow-refresh";

type Question = Parameters<typeof useFreshness>[0][number];
const answer = (n: number) => ({ n });
const old = answer(1);
const known: Question = { data: old, error: undefined, refreshing: false };
const again: Question = { ...known, refreshing: true };

describe("whether hours may still be shown", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const start = (question: Question) =>
    renderHook(({ q }) => useFreshness([q]), { initialProps: { q: question } });

  it("a quick answer changes nothing; after 0.8 s they are being counted", () => {
    const { result, rerender } = start(known);
    rerender({ q: again });
    act(() => vi.advanceTimersByTime(799));
    expect(result.current).toBe("known");
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe("counting");
    rerender({ q: { ...known, data: answer(2) } });
    expect(result.current).toBe("known");
  });

  it("after a failure they stay old until a new answer is here, also while it is asked for", () => {
    const { result, rerender } = start(known);
    rerender({ q: { ...known, error: new Error("500") } });
    expect(result.current).toBe("old");
    rerender({ q: again });
    expect(result.current).toBe("old");
    rerender({ q: { ...known, data: answer(2) } });
    expect(result.current).toBe("known");
  });

  it("the first answer is not old: there was none before", () => {
    const { result } = start({ data: undefined, error: new Error("500"), refreshing: false });
    expect(result.current).toBe("known");
  });
});

describe("the calendar without hours", () => {
  const calendar = {
    days: [{ date: "2027-01-04", kind: "class", minutes: 390, status: "ok", left: {} }],
    over: [{ from: "2027-01-04" }],
  } as unknown as CalendarRange;

  it("keeps the days and drops every figure and every problem", () => {
    const without = hoursIf("old", calendar);
    expect(without.days[0]).toMatchObject({ date: "2027-01-04", minutes: 0, left: null });
    expect(without.over).toEqual([]);
    expect(hoursIf("counting", calendar)).toEqual(without);
  });
  it("is the same answer while it is known", () =>
    expect(hoursIf("known", calendar)).toBe(calendar));
});
