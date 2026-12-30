import { render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { DataProvider, useApi } from "@/lib/query";
import { useSession } from "@/lib/session";

// The app's own client, as the pages use it: the server for people, the engine in
// the browser for a demo.

const Session = () => <p>{useSession().status}</p>;
const answers = (status: number, body = "") =>
  vi.fn(async (...asked: Parameters<typeof fetch>) => {
    void asked;
    return new Response(body, { status });
  });

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["nobody is signed in", 401, "signedOut"],
  ["the site has no API behind it", 404, "signedOut"],
  ["the server is in trouble", 500, "error"],
])("when %s (%i): %s", async (_, status, words) => {
  vi.stubGlobal("fetch", answers(status, "<h1>no</h1>"));
  render(
    <DataProvider>
      <Session />
    </DataProvider>,
  );
  expect(await screen.findByText(words)).toBeInTheDocument();
});

/** Stands in for public/demo/worker.js. */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage?: (e: { data: unknown }) => void;
  asked: string[] = [];
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage({ id, path }: { id: number; path: string }) {
    this.asked.push(path);
    const body = JSON.stringify({ user: { id: "demo" }, jobs: [] });
    queueMicrotask(() => this.onmessage?.({ data: { id, status: 200, body } }));
  }
  terminate() {}
}
beforeEach(() => (FakeWorker.all = []));

it("keeps the running demo when the page draws itself again", async () => {
  const server = answers(401);
  vi.stubGlobal("fetch", server);
  vi.stubGlobal("Worker", FakeWorker);
  const { result, rerender } = renderHook(() => useApi(), {
    wrapper: ({ children }) => <DataProvider>{children}</DataProvider>,
    reactStrictMode: true,
  });
  const first = result.current;
  await first.startDemo();
  rerender();
  rerender();
  expect(result.current).toBe(first);
  await result.current.listJobs();
  expect(FakeWorker.all.map((w) => w.asked)).toEqual([["/api/demo/session", "/api/jobs"]]);
  expect(server).not.toHaveBeenCalled();
});
