import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UserContext, useToday } from "@/components/frame/user";
import { TodayAnswer } from "@/components/settings/today-answer";
import type { DashboardStatus, Meter, OverStretch, User } from "@/lib/api";
import { renderApp, windowOf } from "@/tests/render";

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/components/town/town", () => ({
  useDoor: () => {},
  TownLink: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const meter = (remainingMinutes: number): Meter => ({
  rule: "class_window_cap",
  capMinutes: 1680,
  usedMinutes: 1680 - remainingMinutes,
  remainingMinutes,
  bufferLeftMinutes: remainingMinutes - 90,
  status: remainingMinutes < 0 ? "over" : "ok",
});
const statusOn = (date: string, over: OverStretch[] = []) =>
  ({
    date,
    mode: "safe",
    safetyBufferMinutes: 90,
    today: { date, windowStart: "2026-12-22", windowEnd: "2026-12-28", binding: meter(780) },
    currentWindow: windowOf(900),
    over,
    outlook: [],
  }) as unknown as DashboardStatus;

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const user = { timezone: "Asia/Tokyo", permitStatus: "comprehensive" } as User;
const show = (ui: React.ReactElement, status?: () => Promise<DashboardStatus>) =>
  renderApp(<UserContext.Provider value={user}>{ui}</UserContext.Provider>, { status });

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-28T23:58:30+09:00") }));
afterEach(() => vi.useRealTimers());

describe("an app that stays open past midnight", () => {
  it("has another today without anything else happening", async () => {
    const Day = () => <p>{useToday()}</p>;
    show(<Day />);
    expect(screen.getByText("2026-12-28")).toBeInTheDocument();
    await pass(2 * 60_000);
    expect(screen.getByText("2026-12-29")).toBeInTheDocument();
  });

  it("does not call yesterday's hours today's in My room", async () => {
    let answer = statusOn("2026-12-28");
    show(<TodayAnswer />, async () => answer);
    await pass(50);
    expect(screen.getByText(/left today/)).toBeInTheDocument();
    await pass(2 * 60_000);
    expect(screen.queryByText(/left today/)).toBeNull();
    answer = statusOn("2026-12-29");
    await pass(30_000);
    expect(screen.getByText(/left today/)).toBeInTheDocument();
  });
});

it("names the first problem in My room and counts the others", async () => {
  const over = (from: string, to: string): OverStretch => ({
    from,
    to,
    worst: meter(-60),
    worstFrom: from,
    worstTo: to,
  });
  const stretches = [over("2027-01-17", "2027-01-23"), over("2027-01-02", "2027-01-08")];
  show(<TodayAnswer />, async () => statusOn("2026-12-28", stretches));
  await pass(50);
  expect(screen.getByText(/2–8\sJan and 1 more/)).toBeInTheDocument();
});
