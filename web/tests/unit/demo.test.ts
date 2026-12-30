import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api";
import { prepareDemo, withDemo } from "@/lib/demo";

type Message = { id: number; now: number; method: string; path: string; body: string };

/** Stands in for public/demo/worker.js. */
class FakeWorker {
  static all: FakeWorker[] = [];
  static isBroken = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  asked: Message[] = [];
  isRunning = true;

  constructor(readonly url: string) {
    FakeWorker.all.push(this);
  }
  postMessage(message: Message) {
    this.asked.push(message);
    const { id, path } = message;
    queueMicrotask(() => {
      if (!this.isRunning) return;
      if (FakeWorker.isBroken) return this.onmessage?.({ data: { failed: true } });
      const status = path === "/api/auth/logout" ? 204 : 200;
      const body = JSON.stringify({ user: { id: "demo" }, jobs: [], shift: {} });
      this.onmessage?.({ data: { id, status, body: status === 204 ? "" : body } });
    });
  }
  terminate() {
    this.isRunning = false;
  }
}

function open() {
  const server = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void [input, init];
    return new Response(JSON.stringify({ user: { id: "real" }, jobs: [] }));
  });
  const api = createApiClient({ fetch: withDemo(server) });
  const heard = () => server.mock.calls.map(([url]) => String(url));
  return { api, server, heard };
}

beforeEach(() => vi.stubGlobal("Worker", FakeWorker));
afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.all = [];
  FakeWorker.isBroken = false;
});

describe("where requests go", () => {
  it("without a demo everything goes to the server, and nothing is downloaded", async () => {
    const { api, heard } = open();
    await api.signInWithGoogle("token");
    expect((await api.me()).id).toBe("real");
    await api.listJobs();
    await api.logout();
    expect(heard()).toEqual(["/api/auth/google", "/api/me", "/api/jobs", "/api/auth/logout"]);
    expect(FakeWorker.all).toEqual([]);
  });

  it("during a demo nothing goes to the server", async () => {
    const { api, server } = open();
    expect((await api.startDemo()).id).toBe("demo");
    await api.me();
    await api.listShifts("2026-12-01", "2026-12-31");
    await api.deleteShift("s1");
    await api.logout();
    expect(server).not.toHaveBeenCalled();
    expect(FakeWorker.all[0]!.asked.map((a) => `${a.method} ${a.path}`)).toEqual([
      "POST /api/demo/session",
      "GET /api/me",
      "GET /api/shifts?from=2026-12-01&to=2026-12-31",
      "DELETE /api/shifts/s1",
      "POST /api/auth/logout",
    ]);
  });

  it("the end of the demo throws its data away and leads back to the server", async () => {
    const { api, heard } = open();
    await api.startDemo();
    await api.logout();
    expect(FakeWorker.all[0]!.isRunning).toBe(false);
    expect((await api.me()).id).toBe("real");
    expect(heard()).toEqual(["/api/me"]);
  });

  it("signing in ends a demo: the token goes to the server only", async () => {
    const { api, heard } = open();
    await api.startDemo();
    expect((await api.signInWithGoogle("token")).id).toBe("real");
    expect(heard()).toEqual(["/api/auth/google"]);
    expect(JSON.stringify(FakeWorker.all[0]!.asked)).not.toContain("token");
    expect(FakeWorker.all[0]!.isRunning).toBe(false);
  });

  it("a second demo begins anew", async () => {
    const { api } = open();
    await api.startDemo();
    await api.startDemo();
    expect(FakeWorker.all.map((w) => w.isRunning)).toEqual([false, true]);
  });
});

describe("a demo that is prepared before the tap", () => {
  it("is the one that starts, and is prepared only once", async () => {
    const { api, server } = open();
    prepareDemo();
    prepareDemo();
    expect(FakeWorker.all.map((w) => w.asked)).toEqual([[]]);
    expect((await api.startDemo()).id).toBe("demo");
    expect(FakeWorker.all).toHaveLength(1);
    expect(server).not.toHaveBeenCalled();
  });

  it("does not catch requests: until the tap they go to the server", async () => {
    const { api, heard } = open();
    prepareDemo();
    expect((await api.me()).id).toBe("real");
    expect(heard()).toEqual(["/api/me"]);
    await api.signInWithGoogle("token");
    expect(FakeWorker.all[0]!.isRunning).toBe(false);
  });

  it("is tried again on the tap when it could not be prepared", async () => {
    const { api } = open();
    prepareDemo();
    FakeWorker.all[0]!.onmessage?.({ data: { failed: true } });
    expect((await api.startDemo()).id).toBe("demo");
    expect(FakeWorker.all).toHaveLength(2);
  });

  it("is not prepared when the browser saves data", () => {
    Object.defineProperty(navigator, "connection", {
      value: { saveData: true },
      configurable: true,
    });
    prepareDemo();
    Reflect.deleteProperty(navigator, "connection");
    expect(FakeWorker.all).toEqual([]);
  });
});

it("a demo that cannot start fails, and can be tried again", async () => {
  const { api } = open();
  FakeWorker.isBroken = true;
  await expect(api.startDemo()).rejects.toThrow(TypeError);
  FakeWorker.isBroken = false;
  expect((await api.startDemo()).id).toBe("demo");
});

it("requests that wait when the demo breaks fail like a lost connection", async () => {
  const { api } = open();
  await api.startDemo();
  const waiting = api.listJobs();
  FakeWorker.all[0]!.onerror?.();
  await expect(waiting).rejects.toThrow(TypeError);
});
