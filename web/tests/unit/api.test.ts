import { describe, expect, it, vi } from "vitest";

import { ApiError, createApiClient } from "@/lib/api";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createApiClient", () => {
  it("calls /healthz on the base URL and returns the body", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, { status: "ok", time: "2026-12-17T00:00:00Z" }),
    );
    const api = createApiClient({ baseUrl: "http://localhost:8080/", fetch: fetchMock });

    await expect(api.health()).resolves.toEqual({ status: "ok", time: "2026-12-17T00:00:00Z" });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/healthz",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it.each([
    {
      name: "API error envelope",
      res: () => jsonResponse(429, { error: { code: "rate_limited", message: "Slow down" } }),
      want: { status: 429, code: "rate_limited", message: "Slow down" },
    },
    {
      name: "non-JSON error body",
      res: () =>
        new Response("<html>bad gateway</html>", { status: 502, statusText: "Bad Gateway" }),
      want: { status: 502, code: "http_error", message: "Bad Gateway" },
    },
  ])("throws ApiError for $name", async ({ res, want }) => {
    const api = createApiClient({ baseUrl: "", fetch: vi.fn(async () => res()) });
    const err = await api.health().catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject(want);
  });
});
