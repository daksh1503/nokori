import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { useCheck, WAIT_MS } from "@/components/check/use-check";
import type { ApiClient, LimitSettings, User } from "@/lib/api";
import { DataProvider, QueryCache, useQuery } from "@/lib/query";
import { useChangeLimits } from "@/lib/use-change-limits";
import { useChangeMe } from "@/lib/use-change-me";
import { useRefreshOnReturn } from "@/lib/use-return";

const START = { mode: "standard", safetyBufferMinutes: 90 } as LimitSettings;
function wrapperFor(api: Partial<ApiClient>) {
  const value = { cache: new QueryCache(), api: api as ApiClient };
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(DataProvider, value as never, children);
  };
}
const soon = () => new Promise((r) => setTimeout(r, 5));

describe("changing the limits", () => {
  it("keeps a change that is still on its way when the next one is made", async () => {
    let server = START;
    const updateLimits = vi.fn(async (limits: LimitSettings) => {
      await soon();
      server = limits;
      await soon();
      return limits;
    });
    const { result } = renderHook(useChangeLimits, {
      wrapper: wrapperFor({ getLimits: async () => server, updateLimits } as never),
    });
    await Promise.all([
      result.current({ mode: "safe" }),
      result.current({ safetyBufferMinutes: 120 }),
    ]);
    expect(server).toMatchObject({ mode: "safe", safetyBufferMinutes: 120 });
  });

  it("still makes the next change after one that failed", async () => {
    let server = START;
    const updateLimits = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockImplementation(async (limits: LimitSettings) => (server = limits));
    const { result } = renderHook(useChangeLimits, {
      wrapper: wrapperFor({ getLimits: async () => server, updateLimits }),
    });
    const first = result.current({ mode: "safe" });
    const second = result.current({ safetyBufferMinutes: 120 });
    await expect(first).rejects.toThrow("offline");
    await second;
    expect(server).toMatchObject({ mode: "standard", safetyBufferMinutes: 120 });
  });

  it("asks again for limits and hours when the answer was lost", async () => {
    let server = START;
    const updateLimits = async (limits: LimitSettings) => {
      server = limits;
      throw new TypeError("connection lost");
    };
    const status = vi.fn(async () => server.mode);
    const { result } = renderHook(
      () => ({
        change: useChangeLimits(),
        limits: useQuery("limits", (api) => api.getLimits()),
        hours: useQuery("status", (api) => api.status() as Promise<unknown>),
      }),
      { wrapper: wrapperFor({ getLimits: async () => server, updateLimits, status } as never) },
    );
    await act(soon);
    expect(result.current.hours.data).toBe("standard");
    await act(async () => {
      await expect(result.current.change({ mode: "safe" })).rejects.toThrow("connection lost");
      await soon();
    });
    expect(result.current.limits.data?.mode).toBe("safe");
    expect(result.current.hours.data).toBe("safe");
  });
});

describe("changing something about the student", () => {
  it("shows what the server has when the answer was lost", async () => {
    let server = { timezone: "Asia/Tokyo" } as User;
    const updateMe = async (patch: Partial<User>) => {
      server = { ...server, ...patch };
      throw new TypeError("connection lost");
    };
    const { result } = renderHook(
      () => ({ change: useChangeMe(), me: useQuery("me", (api) => api.me()) }),
      { wrapper: wrapperFor({ me: async () => server, updateMe } as never) },
    );
    await act(soon);
    await act(async () => {
      await expect(result.current.change({ timezone: "Asia/Seoul" }, ["status"])).rejects.toThrow();
      await soon();
    });
    expect(result.current.me.data?.timezone).toBe("Asia/Seoul");
    expect(result.current.me.error).toBeUndefined();
  });
});

describe("a late answer", () => {
  it("to a new name does not bring back the old work permit", async () => {
    let server = { displayName: "A", permitStatus: "active" } as unknown as User;
    let answerName = () => {};
    const updateMe = async (change: Partial<User>) => {
      server = { ...server, ...change };
      const answer = server;
      if ("displayName" in change) await new Promise<void>((go) => (answerName = go));
      return answer;
    };
    const { result } = renderHook(
      () => ({ me: useQuery("me", (a) => a.me()).data, change: useChangeMe() }),
      { wrapper: wrapperFor({ me: async () => server, updateMe } as never) },
    );
    await act(soon);
    await act(async () => {
      const name = result.current.change({ displayName: "B" });
      await soon();
      await result.current.change({ permitStatus: "none" }, ["status"]);
      answerName();
      await name;
    });
    expect(result.current.me).toMatchObject({ displayName: "B", permitStatus: "none" });
  });
});

describe("Can I take this shift?", () => {
  it("drops its answer while a limit is being saved, and then asks again", async () => {
    let server = START;
    let save = () => {};
    const checkShift = vi.fn(async () => ({ mode: server.mode, overlaps: [] }));
    const updateLimits = async (limits: LimitSettings) => {
      await new Promise<void>((go) => (save = go));
      return (server = limits);
    };
    const question = { date: "2027-01-02", start: "17:00", end: "22:00", breakMinutes: 0 };
    const { result } = renderHook(
      () => ({ check: useCheck(question, "2026-12-28"), change: useChangeLimits() }),
      { wrapper: wrapperFor({ getLimits: async () => server, updateLimits, checkShift } as never) },
    );
    const wait = () => act(() => new Promise((r) => setTimeout(r, WAIT_MS + 50)));
    await wait();
    expect(result.current.check.state).toBe("answered");
    let done: Promise<void> | undefined;
    await act(async () => {
      done = result.current.change({ mode: "safe" });
      await soon();
    });
    expect(result.current.check.state).toBe("asking");
    await act(async () => {
      save();
      await done;
    });
    await wait();
    expect(result.current.check).toMatchObject({ state: "answered", check: { mode: "safe" } });
  });
});

describe("coming back to the app", () => {
  const look = (state: string) => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(state as never);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
  };

  it("asks for the hours again after a while, not after a moment", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const status = vi.fn(async () => "hours");
    renderHook(
      () => {
        useRefreshOnReturn();
        return useQuery("status", (a) => a.status());
      },
      { wrapper: wrapperFor({ status } as never) },
    );
    look("hidden");
    vi.advanceTimersByTime(14_000);
    look("visible");
    expect(status).toHaveBeenCalledTimes(1);
    look("hidden");
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    look("visible");
    expect(status).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
});
