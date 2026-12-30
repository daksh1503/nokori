import type { Page, Route } from "@playwright/test";

/**
 * A small in-memory stand-in for the Go API, served through page.route, so
 * the E2E tests can run the static build in CI without Go or Postgres. Hour
 * figures here are fixed fixtures (the real numbers come from internal/rules,
 * which has its own tests); this fake only checks overlaps.
 */
type Shift = {
  id: string;
  jobId: string;
  branchId: string | null;
  date: string;
  start: string;
  end: string;
  endsNextDay: boolean;
  breakMinutes: number;
  workedMinutes: number;
  startAt: string;
  endAt: string;
  source: "manual";
  note: string;
  createdAt: string;
  updatedAt: string;
};

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

function span(date: string, start: string, end: string): [number, number] {
  const day = Date.parse(`${date}T00:00:00Z`) / 60000;
  const s = day + minutes(start);
  let e = day + minutes(end);
  if (e <= s) e += 1440;
  return [s, e];
}

export const plusDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date());
}

const meter = (used: number, cap = 1680) => ({
  rule: "class_window_cap",
  capMinutes: cap,
  usedMinutes: used,
  remainingMinutes: cap - used,
  bufferLeftMinutes: cap - used - 90,
  status: cap - used < 0 ? "over" : cap - used <= 90 ? "caution" : "ok",
});

const windowOf = (start: string, used: number) => ({
  start,
  end: start,
  classMinutes: used,
  totalMinutes: used,
  isCrossover: false,
  status: meter(used).status,
  binding: meter(used),
  caps: [meter(used)],
  days: Array.from({ length: 7 }, (_, i) => ({
    date: start,
    kind: "class",
    minutes: i === 0 ? used : 0,
  })),
});

export type FakeApi = { requests: { method: string; path: string; body: unknown }[] };

/** `elsewhere`: minutes already in every 7-day window besides the shifts the test can touch. */
/**
 * In place of the demo engine (public/demo/worker.js): asks under /api, where the
 * answers of this file are. demo.spec.ts is about the engine itself.
 */
const FAKE_DEMO = `self.onmessage = async ({ data: { id, method, path, body } }) => {
  const headers = { "Content-Type": "application/json" };
  const answer = await fetch(path, { method, headers, body: body || undefined });
  self.postMessage({ id, status: answer.status, body: await answer.text() });
};`;

export async function fakeApi(page: Page, { elsewhere = 1110 } = {}): Promise<FakeApi> {
  const t = today();
  let user: Record<string, unknown> | null = null;
  const jobs = [
    {
      id: "job-konbini",
      name: "Konbini",
      color: "#0F766E",
      hourlyWageYen: 1150,
      transportYenPerShift: 0,
      payPeriodCloseDay: 25,
      archived: false,
      createdAt: "",
      updatedAt: "",
    },
  ];
  const shifts: Shift[] = [];
  let made = 10;
  const mk = (id: string, date: string, start: string, end: string): Shift => {
    const [s, e] = span(date, start, end);
    return {
      id,
      jobId: "job-konbini",
      branchId: null,
      date,
      start,
      end,
      endsNextDay: end <= start,
      breakMinutes: 0,
      workedMinutes: e - s,
      startAt: new Date(`${date}T${start}:00+09:00`).toISOString(),
      endAt: new Date(Date.parse(`${date}T${start}:00+09:00`) + (e - s) * 60_000).toISOString(),
      source: "manual",
      note: "",
      createdAt: "",
      updatedAt: "",
    };
  };
  const state: FakeApi = { requests: [] };

  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

  const overlaps = (date: string, start: string, end: string, exclude?: string) => {
    const [s, e] = span(date, start, end);
    return shifts
      .filter((x) => x.id !== exclude)
      .filter((x) => {
        const [xs, xe] = span(x.date, x.start, x.end);
        return xs < e && xe > s;
      })
      .map(({ id, jobId, date: d, start: a, end: b }) => ({
        id,
        jobId,
        date: d,
        start: a,
        end: b,
      }));
  };

  const usedNow = (without?: string) =>
    elsewhere + shifts.filter((s) => s.id !== without).reduce((a, s) => a + s.workedMinutes, 0);
  /** One stretch around today while the fixture's total is over 28h. */
  const overNow = (used: number) =>
    used > 1680
      ? [
          {
            from: plusDays(t, -6),
            to: plusDays(t, 6),
            worst: meter(used),
            worstFrom: plusDays(t, -6),
            worstTo: t,
          },
        ]
      : [];

  await page.route("**/demo/worker.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: FAKE_DEMO }),
  );
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    const body = req.postData() ? JSON.parse(req.postData()!) : undefined;
    state.requests.push({ method, path, body });

    if (path === "/api/demo/session" && method === "POST") {
      user = {
        id: "u1",
        email: null,
        displayName: "Demo student",
        locale: "en",
        timezone: "Asia/Tokyo",
        permitStatus: "comprehensive",
        isDemo: true,
        demoExpiresAt: "",
      };
      shifts.push(mk("s1", t, "17:00", "22:00"));
      return json(route, 201, { user });
    }
    if (path === "/api/auth/logout") {
      user = null;
      return route.fulfill({ status: 204 });
    }
    if (!user)
      return json(route, 401, { error: { code: "unauthorized", message: "Sign in first." } });

    if (path === "/api/me") return json(route, 200, { user });
    if (path === "/api/jobs") return json(route, 200, { jobs });
    if (path.endsWith("/branches")) return json(route, 200, { branches: [] });
    if (path === "/api/vacations") return json(route, 200, { vacations: [] });
    if (path === "/api/settings/limits")
      return json(route, 200, {
        limits: {
          mode: "safe",
          classWindowCapMinutes: 1680,
          vacationWindowCapMinutes: 2400,
          vacationDailyCapMinutes: 480,
          safetyBufferMinutes: 90,
          minSafetyBufferMinutes: 30,
        },
      });
    if (path === "/api/status") {
      const used = usedNow();
      return json(route, 200, {
        status: {
          date: t,
          mode: "safe",
          safetyBufferMinutes: 90,
          today: { date: t, windowStart: t, windowEnd: t, binding: meter(used) },
          upcoming: { date: t, windowStart: t, windowEnd: t, binding: meter(used) },
          currentWindow: windowOf(t, used),
          busiest: windowOf(t, used),
          next7: Array.from({ length: 7 }, (_, i) => ({
            date: t,
            kind: "class",
            minutes: i ? 0 : 300,
            status: "ok",
          })),
          alerts: [],
          over: overNow(used),
          // Fixture totals; the real ones come from internal/rules.
          outlook: Array.from({ length: 28 }, (_, i) => {
            const date = plusDays(t, i);
            const m = meter(Math.max(0, used - i * 45));
            return {
              date,
              kind: "class",
              minutes: i ? 0 : 300,
              windowStart: plusDays(date, -6),
              window: m,
              binding: m,
            };
          }),
        },
      });
    }
    if (path === "/api/calendar") {
      const from = url.searchParams.get("from")!;
      const to = url.searchParams.get("to")!;
      const days = [];
      for (
        let d = Date.parse(`${from}T00:00:00Z`);
        d <= Date.parse(`${to}T00:00:00Z`);
        d += 86400000
      ) {
        const date = new Date(d).toISOString().slice(0, 10);
        const m = shifts.filter((s) => s.date === date).reduce((a, s) => a + s.workedMinutes, 0);
        const left =
          date < t
            ? null
            : { date, windowStart: plusDays(t, -6), windowEnd: t, binding: meter(usedNow()) };
        days.push({ date, kind: "class", minutes: m, status: "ok", left });
      }
      return json(route, 200, { days, over: overNow(usedNow()) });
    }
    if (path === "/api/calendar/fix") {
      // Shifts from today count as not started, so the tests don't depend on the clock.
      const options = shifts
        .filter((s) => s.date >= t)
        .map((s) => {
          const stillOver = overNow(usedNow(s.id));
          return { shiftId: s.id, clears: !stillOver.length, stillOver };
        });
      return json(route, 200, { options });
    }
    if (path === "/api/shifts" && method === "GET") {
      const from = url.searchParams.get("from")!;
      const to = url.searchParams.get("to")!;
      return json(route, 200, { shifts: shifts.filter((s) => s.date >= from && s.date <= to) });
    }
    if (path === "/api/shifts" && method === "POST") {
      const conflicts = overlaps(body.date, body.start, body.end);
      if (conflicts.length)
        return json(route, 409, {
          error: {
            code: "overlapping_shift",
            message: "You already have a shift at this time.",
            conflicts,
          },
        });
      const s = mk(`s${++made}`, body.date, body.start, body.end);
      shifts.push(s);
      return json(route, 201, { shift: s });
    }
    const one = path.match(/^\/api\/shifts\/([^/]+)$/);
    if (one && method === "DELETE") {
      const i = shifts.findIndex((s) => s.id === one[1]);
      if (i >= 0) shifts.splice(i, 1);
      return route.fulfill({ status: 204 });
    }
    if (one && method === "PATCH") {
      const i = shifts.findIndex((s) => s.id === one[1]);
      if (i < 0)
        return json(route, 404, { error: { code: "not_found", message: "Shift not found." } });
      const next = { ...shifts[i]!, ...body };
      const conflicts = overlaps(next.date, next.start, next.end, next.id);
      if (conflicts.length)
        return json(route, 409, {
          error: {
            code: "overlapping_shift",
            message: "You already have a shift at this time.",
            conflicts,
          },
        });
      shifts[i] = mk(next.id, next.date, next.start, next.end);
      return json(route, 200, { shift: shifts[i] });
    }
    if (path === "/api/check-shift") {
      const [s, e] = span(body.date, body.start, body.end);
      const proposed = e - s - (body.breakMinutes ?? 0);
      const clash = overlaps(body.date, body.start, body.end, body.excludeShiftId);
      return json(route, 200, {
        check: {
          safe: proposed <= 270,
          proposedMinutes: proposed,
          maxSafeMinutes: 180,
          legalMaxMinutes: 270,
          safetyBufferMinutes: 90,
          issues:
            proposed > 180
              ? [
                  {
                    rule: "class_window_cap",
                    windowStart: t,
                    windowEnd: t,
                    capMinutes: 1680,
                    usedMinutes: 1410 + proposed,
                    remainingMinutes: 270 - proposed,
                    status: proposed > 270 ? "over" : "caution",
                    overByMinutes: Math.max(0, proposed - 270),
                    intoBufferMinutes: proposed - 180,
                    preExisting: false,
                  },
                ]
              : [],
          busiestBefore: windowOf(t, 1410),
          busiestAfter: windowOf(t, 1410 + proposed),
          tightest: { windowStart: t, windowEnd: plusDays(t, 6), meter: meter(1410 + proposed) },
          overlaps: clash,
          nextSafeDate: proposed > 180 || clash.length ? plusDays(body.date, 3) : null,
        },
      });
    }
    return json(route, 404, { error: { code: "not_found", message: `fake: ${method} ${path}` } });
  });
  return state;
}
