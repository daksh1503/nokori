import { describe, expect, it, vi } from "vitest";

import { ApiError, createApiClient, overlapConflicts, READ_LIMIT_MS } from "@/lib/api";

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

describe("API endpoints", () => {
  function setup(status: number, body?: unknown) {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      body === undefined ? new Response(null, { status }) : jsonResponse(status, body),
    );
    const api = createApiClient({ baseUrl: "", fetch: fetchMock });
    const call = (i = 0) => {
      const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit];
      return { url, init, body: init.body ? JSON.parse(String(init.body)) : undefined };
    };
    return { api, call };
  }

  it("sends writes as JSON with cookies and unwraps the response", async () => {
    const shift = { id: "s1", date: "2026-12-19", start: "22:00", end: "06:00", endsNextDay: true };
    const { api, call } = setup(201, { shift });
    const input = {
      jobId: "j1",
      date: "2026-12-19",
      start: "22:00",
      end: "06:00",
      breakMinutes: 60,
    };

    await expect(api.createShift(input)).resolves.toEqual(shift);
    const { url, init, body } = call();
    expect(url).toBe("/api/shifts");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
    expect(body).toEqual(input);
  });

  it("logout sends an empty JSON body (the API refuses non-JSON writes)", async () => {
    const { api, call } = setup(204);
    await expect(api.logout()).resolves.toBeUndefined();
    expect(call().init.body).toBe("{}");
  });

  it("deletes return undefined on 204 and escape ids", async () => {
    const { api, call } = setup(204);
    await expect(api.deleteBranch("job/1", "b?2")).resolves.toBeUndefined();
    expect(call().url).toBe("/api/jobs/job%2F1/branches/b%3F2");
    expect(call().init.method).toBe("DELETE");
  });

  it("lists shifts for a date range", async () => {
    const { api, call } = setup(200, { shifts: [] });
    await expect(api.listShifts("2026-12-01", "2026-12-31")).resolves.toEqual([]);
    expect(call().url).toBe("/api/shifts?from=2026-12-01&to=2026-12-31");
  });

  it("deletes a job at its own URL and passes on why it can't", async () => {
    const { api, call } = setup(409, { error: { code: "job_has_shifts", message: "Archive it" } });
    await expect(api.deleteJob("j1")).rejects.toMatchObject({
      status: 409,
      code: "job_has_shifts",
    });
    expect(call().url).toBe("/api/jobs/j1");
    expect(call().init.method).toBe("DELETE");
  });

  it("starts a demo and returns the user", async () => {
    const user = { id: "u1", isDemo: true, demoExpiresAt: "2026-12-19T00:00:00Z" };
    const { api, call } = setup(201, { user });
    await expect(api.startDemo()).resolves.toEqual(user);
    expect(call().url).toBe("/api/demo/session");
  });
});

describe("overlapping shifts", () => {
  it("exposes the conflicting shifts from a 409 overlapping_shift", async () => {
    const conflict = { id: "s1", jobId: "j1", date: "2026-12-18", start: "17:00", end: "22:00" };
    const api = createApiClient({
      baseUrl: "",
      fetch: vi.fn<typeof fetch>(async () =>
        jsonResponse(409, {
          error: { code: "overlapping_shift", message: "busy", conflicts: [conflict] },
        }),
      ),
    });
    const err = await api
      .createShift({ jobId: "j2", date: "2026-12-18", start: "18:00", end: "21:00" })
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(overlapConflicts(err)).toEqual([conflict]);
  });

  it("returns null for other errors", () => {
    expect(overlapConflicts(new ApiError(404, "not_found", "x"))).toBeNull();
    expect(overlapConflicts(new Error("x"))).toBeNull();
  });
});

describe("updateVacation", () => {
  it("sends a JSON PATCH to the period's URL", async () => {
    const vacation = {
      id: "v 1",
      label: "Spring break",
      startDate: "2027-02-01",
      endDate: "2027-04-05",
    };
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(200, { vacation }));
    const api = createApiClient({ baseUrl: "", fetch: fetchMock });

    await expect(api.updateVacation("v 1", { endDate: "2027-04-05" })).resolves.toEqual(vacation);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/vacations/v%201");
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(init?.body as string)).toEqual({ endDate: "2027-04-05" });
  });
});

describe("a question without an answer", () => {
  it("fails like a lost connection when the time is up; a change is never given up", async () => {
    vi.useFakeTimers();
    try {
      const silent = vi.fn(() => new Promise<Response>(() => {}));
      const api = createApiClient({ baseUrl: "http://api.test", fetch: silent });
      const asked = vi.fn();
      const changed = vi.fn();
      api.status().catch(asked);
      api.deleteShift("1").catch(changed);
      await vi.advanceTimersByTimeAsync(READ_LIMIT_MS - 1);
      expect(asked).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(asked.mock.calls[0]![0]).toBeInstanceOf(TypeError);
      expect(changed).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
