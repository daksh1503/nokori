import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ApiClient } from "@/lib/api";
import { DataProvider, QueryCache, useQuery } from "@/lib/query";

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("QueryCache", () => {
  it("loads once and shares the result", async () => {
    const c = new QueryCache();
    const fetcher = vi.fn(async () => 1);
    c.ensure("jobs", fetcher);
    c.ensure("jobs", fetcher);
    await tick();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(c.snapshot("jobs")?.data).toBe(1);
  });

  it("invalidates by prefix, not by substring", async () => {
    const c = new QueryCache();
    const a = vi.fn(async () => "a");
    const b = vi.fn(async () => "b");
    const other = vi.fn(async () => "x");
    c.ensure("shifts:2026-12-01:2026-12-31", a);
    c.ensure("shifts", b);
    c.ensure("shiftsArchive", other);
    await tick();
    c.invalidate("shifts");
    await tick();
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it("ignores an older answer that arrives after a newer one", async () => {
    const c = new QueryCache();
    let resolveOld!: (v: string) => void;
    void c.load("me", () => new Promise<string>((r) => (resolveOld = r)));
    await c.load("me", async () => "new");
    resolveOld("old");
    await tick();
    expect(c.snapshot("me")?.data).toBe("new");
  });

  it("rewrites cached lists optimistically and notifies", async () => {
    const c = new QueryCache();
    c.ensure("shifts:a:b", async () => [1, 2]);
    await tick();
    const listener = vi.fn();
    c.subscribe(listener);
    c.update<number[]>("shifts", (xs) => [...xs, 3]);
    expect(c.snapshot("shifts:a:b")?.data).toEqual([1, 2, 3]);
    expect(listener).toHaveBeenCalled();
  });

  it("keeps errors and clears everything on sign-out", async () => {
    const c = new QueryCache();
    c.ensure("status", async () => {
      throw new Error("down");
    });
    await tick();
    expect(c.snapshot("status")?.error).toBeInstanceOf(Error);
    c.clear();
    expect(c.snapshot("status")).toBeUndefined();
  });

  it("never shows the next session a late answer of the last one", async () => {
    const c = new QueryCache();
    let answerOld: (hours: string) => void = () => {};
    c.ensure("status", () => new Promise((resolve) => (answerOld = resolve)));
    c.clear();
    c.ensure("status", () => new Promise(() => {}));
    answerOld("hours of the last student");
    await tick();
    expect(c.snapshot("status")).toMatchObject({ loading: true });
    expect(c.snapshot("status")?.data).toBeUndefined();
  });
});

describe("useQuery", () => {
  it("counts an answer as out of date from the start of a save until the new one is here", async () => {
    const cache = new QueryCache();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(DataProvider, { cache, api: {} as ApiClient } as never, children);
    let answer = 1;
    const { result } = renderHook(() => useQuery("status:today", async () => answer), { wrapper });
    await waitFor(() => expect(result.current.data).toBe(1));
    const seen: boolean[] = [];
    cache.subscribe(() => seen.push(result.current.refreshing));

    let saved: () => void = () => {};
    let work: Promise<void> | undefined;
    act(() => {
      work = cache.whileSaving(["status"], async () => {
        await new Promise<void>((resolve) => (saved = resolve));
        cache.invalidate("status");
      });
    });
    expect(result.current).toMatchObject({ data: 1, refreshing: true });
    answer = 2;
    await act(async () => {
      saved();
      await work;
    });
    await waitFor(() => expect(result.current).toMatchObject({ data: 2, refreshing: false }));
    expect(seen.slice(1)).not.toContain(false);
  });

  it("is up to date again after a save that failed and was asked about", async () => {
    const cache = new QueryCache();
    await expect(
      cache.whileSaving(["shifts"], () => Promise.reject(new Error("offline"))),
    ).rejects.toThrow("offline");
    expect(cache.isSaving("shifts:a:b")).toBe(false);
  });

  it("never keeps the answer for one range under another after invalidate", async () => {
    const cache = new QueryCache();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(DataProvider, { cache, api: {} as ApiClient } as never, children);
    const { result, rerender } = renderHook(
      ({ range }) => useQuery(`calendar:${range}`, async () => range),
      { wrapper, initialProps: { range: "december" } },
    );
    await waitFor(() => expect(result.current.data).toBe("december"));
    rerender({ range: "january" });
    await waitFor(() => expect(result.current.data).toBe("january"));

    act(() => cache.invalidate("calendar"));

    await waitFor(() => expect(cache.snapshot("calendar:december")?.loading).toBe(false));
    expect(cache.snapshot("calendar:december")?.data).toBe("december");
    expect(cache.snapshot("calendar:january")?.data).toBe("january");
  });
});

it("is still saving while one of two changes with the same list is on its way", async () => {
  const cache = new QueryCache();
  const hours = ["calendar"];
  const ends: (() => void)[] = [];
  const work = () => new Promise<void>((resolve) => ends.push(resolve));
  const slow = cache.change(hours, work);
  const quick = cache.change(hours, work);
  ends[1]!();
  await quick;
  expect(cache.isSaving("calendar:2026-12-28")).toBe(true);
  ends[0]!();
  await slow;
  expect(cache.isSaving("calendar:2026-12-28")).toBe(false);
});
