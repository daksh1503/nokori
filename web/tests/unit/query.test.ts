import { describe, expect, it, vi } from "vitest";

import { QueryCache } from "@/lib/query";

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

  it("forgets a failed load ahead, so opening the page tries again", async () => {
    const c = new QueryCache();
    const down = vi.fn(async () => Promise.reject(new Error("offline")));
    c.ensure("limits", down, true);
    await tick();
    expect(c.snapshot("limits")).toBeUndefined();
    c.ensure("limits", async () => "back");
    await tick();
    expect(c.snapshot("limits")?.data).toBe("back");
  });

  it("keeps the error of a load ahead that a page is waiting for", async () => {
    const c = new QueryCache();
    const down = vi.fn(async () => Promise.reject(new Error("offline")));
    c.ensure("limits", down, true);
    c.ensure("limits", down);
    await tick();
    expect(down).toHaveBeenCalledTimes(1);
    expect(c.snapshot("limits")?.error).toEqual(new Error("offline"));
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
});
