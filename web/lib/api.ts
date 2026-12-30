/**
 * Typed client for the Nokori Go API.
 *
 * In production the frontend and API share an origin (Vercel rewrites /api/*
 * to Cloud Run), so the base URL is empty. Locally, set
 * NEXT_PUBLIC_API_BASE_URL=http://localhost:8080.
 */

export type HealthResponse = {
  status: "ok";
  time: string;
};

/** A calendar date in the user's time zone, "YYYY-MM-DD". */
export type DateString = string;
/** A local time in the user's time zone, "HH:MM" (24-hour). */
export type TimeString = string;

export type PermitStatus = "comprehensive" | "none";
export type LimitMode = "safe" | "standard";

export type User = {
  id: string;
  email: string | null;
  displayName: string;
  locale: string;
  /** IANA time zone, e.g. "Asia/Tokyo" (default). Changing it keeps shifts at the same moment. */
  timezone: string;
  permitStatus: PermitStatus;
  isDemo: boolean;
  /** Set for demo users: when the demo and its data are deleted. */
  demoExpiresAt?: string;
};

export type Job = {
  id: string;
  name: string;
  color: string;
  hourlyWageYen: number;
  transportYenPerShift: number;
  payPeriodCloseDay: number | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type JobInput = {
  name: string;
  color: string;
  hourlyWageYen: number;
  transportYenPerShift?: number;
  payPeriodCloseDay?: number | null;
};

export type Branch = {
  id: string;
  jobId: string;
  name: string;
  address: string | null;
  /** null: use the job's wage. */
  hourlyWageYen: number | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BranchInput = {
  name: string;
  address?: string | null;
  hourlyWageYen?: number | null;
};

/**
 * A shift in the user's local time. An end at or before the start means the shift
 * ends the next day (endsNextDay). workedMinutes comes from the rules engine.
 */
export type Shift = {
  id: string;
  jobId: string;
  branchId: string | null;
  date: DateString;
  start: TimeString;
  end: TimeString;
  endsNextDay: boolean;
  breakMinutes: number;
  workedMinutes: number;
  startAt: string;
  endAt: string;
  source: "manual" | "ai_import";
  note: string;
  createdAt: string;
  updatedAt: string;
};

export type ShiftInput = {
  jobId: string;
  branchId?: string | null;
  date: DateString;
  start: TimeString;
  end: TimeString;
  breakMinutes?: number;
  note?: string;
};

export type LimitSettings = {
  mode: LimitMode;
  classWindowCapMinutes: number;
  vacationWindowCapMinutes: number;
  vacationDailyCapMinutes: number;
  safetyBufferMinutes: number;
  /** The smallest buffer the server accepts (30). Read-only. */
  minSafetyBufferMinutes: number;
};

export type LimitSettingsInput = Omit<LimitSettings, "minSafetyBufferMinutes">;

export type VacationPeriod = {
  id: string;
  label: string;
  startDate: DateString;
  endDate: DateString;
};

export type VacationInput = {
  label?: string;
  startDate: DateString;
  endDate: DateString;
};

/** Severity of a limit, from the rules engine. */
export type Status = "ok" | "caution" | "over";
export type DayKind = "class" | "vacation";
/** The limit a meter measures (stable API strings from internal/rules). */
export type Rule =
  | "class_window_cap"
  | "vacation_window_cap"
  | "standard_class_day_cap"
  | "standard_total_cap"
  | "vacation_daily_cap";

/** One limit and how much of it is used. Negative remaining means over. */
export type Meter = {
  rule: Rule;
  /** Only for vacation_daily_cap: the day it applies to. */
  date?: DateString;
  capMinutes: number;
  usedMinutes: number;
  remainingMinutes: number;
  /** remaining − safety buffer; negative inside the buffer. */
  bufferLeftMinutes: number;
  status: Status;
};

export type Day = { date: DateString; kind: DayKind; minutes: number };
/** A day with the worst status of any 7-day window containing it. */
export type DayStatus = Day & { status: Status };

export type Window = {
  start: DateString;
  end: DateString;
  classMinutes: number;
  totalMinutes: number;
  isCrossover: boolean;
  status: Status;
  binding: Meter;
  caps: Meter[];
  days: Day[];
};

export type HoursLeft = {
  date: DateString;
  windowStart: DateString;
  windowEnd: DateString;
  binding: Meter;
};

/** A run of consecutive 7-day windows at caution or over, spanning from..to. */
export type Alert = {
  from: DateString;
  to: DateString;
  status: Exclude<Status, "ok">;
  worst: Meter;
  worstWindowStart: DateString;
};

/**
 * A run of days over a limit. The worst meter counts the days worstFrom to
 * worstTo, so "1h over the limit, 4–10 Jan" names exactly those.
 */
export type OverStretch = {
  from: DateString;
  to: DateString;
  worst: Meter;
  worstFrom: DateString;
  worstTo: DateString;
};

/** A calendar day. `left` is null for past days; days share the same hours, so never add them up. */
export type CalendarDay = DayStatus & { left: HoursLeft | null };
export type CalendarRange = { days: CalendarDay[]; over: OverStretch[] };

/** What removing one coming shift alone would do to a stretch over a limit. */
export type FixOption = { shiftId: string; clears: boolean; stillOver: OverStretch[] };

/** One day of the 4-week outlook: the 7-day window ending on it, as the rules engine checked it. */
export type OutlookDay = {
  date: DateString;
  kind: DayKind;
  minutes: number;
  windowStart: DateString;
  /** The tightest 7-day cap (28h, 40h, or Standard mode's caps). */
  window: Meter;
  /** The tightest meter of all; can be a vacation day's 8h cap. */
  binding: Meter;
};

export type DashboardStatus = {
  date: DateString;
  mode: LimitMode;
  safetyBufferMinutes: number;
  today: HoursLeft;
  upcoming: HoursLeft;
  currentWindow: Window;
  busiest: Window;
  next7: DayStatus[];
  alerts: Alert[];
  /** Stretches over a limit in the next 4 weeks. */
  over: OverStretch[];
  outlook: OutlookDay[];
};

export type ShiftIssue = {
  rule: Rule;
  windowStart?: DateString;
  windowEnd?: DateString;
  date?: DateString;
  capMinutes: number;
  usedMinutes: number;
  remainingMinutes: number;
  status: Exclude<Status, "ok">;
  overByMinutes: number;
  intoBufferMinutes: number;
  /** The limit was already at this status before the shift. */
  preExisting: boolean;
};

export type ShiftCheckInput = {
  date: DateString;
  start: TimeString;
  end: TimeString;
  breakMinutes?: number;
  /** Leave one saved shift out, to check an edit of it. */
  excludeShiftId?: string;
};

export type ShiftCheck = {
  safe: boolean;
  proposedMinutes: number;
  /** Longest shift (same start and break) that keeps the full buffer. Recommend this. */
  maxSafeMinutes: number;
  /** Longest legal shift: no margin, shown as risky. */
  legalMaxMinutes: number;
  safetyBufferMinutes: number;
  issues: ShiftIssue[];
  busiestBefore: Window;
  busiestAfter: Window;
  /** The limit with the least left after the shift, of all it counts towards. Name this one. */
  tightest: { windowStart: DateString; windowEnd: DateString; meter: Meter };
  /** Existing shifts at the same time: a shift like this can't be saved. */
  overlaps: ShiftConflict[];
  /** The first later day these times are safe and free; null when the shift is fine or none was found. */
  nextSafeDate: DateString | null;
};

/** An existing shift that a new or edited shift would overlap. */
export type ShiftConflict = {
  id: string;
  jobId: string;
  date: DateString;
  start: TimeString;
  end: TimeString;
};

/**
 * Error envelope returned by every API error: { error: { code, message, ... } }.
 * Any extra fields (for example `conflicts`) are kept in `details`.
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type FetchLike = typeof fetch;

/**
 * A question that hangs longer than this has failed. Long enough for a server
 * and a database that were asleep. Changes have no limit: one that is given up
 * may still arrive, and "not saved" would then be false.
 */
export const READ_LIMIT_MS = 25_000;

/** Fails like a lost connection when the time is up, so screens treat both the same. */
async function within<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new TypeError("no answer in time"));
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), late]);
  } finally {
    clearTimeout(timer);
  }
}

export type ApiClientOptions = {
  baseUrl?: string;
  fetch?: FetchLike;
};

export function createApiClient(opts: ApiClientOptions = {}) {
  const baseUrl = (opts.baseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
  const doFetch: FetchLike = opts.fetch ?? ((...args) => fetch(...args));

  const request = <T>(path: string, init: RequestInit = {}): Promise<T> =>
    init.method && init.method !== "GET"
      ? ask<T>(path, init)
      : within(READ_LIMIT_MS, (signal) => ask<T>(path, { ...init, signal }));

  async function ask<T>(path: string, init: RequestInit): Promise<T> {
    const res = await doFetch(`${baseUrl}${path}`, {
      credentials: "include",
      ...init,
      headers: { Accept: "application/json", ...init.headers },
    });
    if (!res.ok) {
      let code = "http_error";
      let message = res.statusText;
      let details: Record<string, unknown> = {};
      try {
        const body = (await res.json()) as {
          error?: { code?: string; message?: string } & Record<string, unknown>;
        };
        if (body.error) {
          const { code: c, message: m, ...rest } = body.error;
          code = c ?? code;
          message = m ?? message;
          details = rest;
        }
      } catch {
        // Non-JSON error body; keep the defaults.
      }
      throw new ApiError(res.status, code, message, details);
    }
    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  }

  /** Sends body as JSON. Writes must be application/json or the API refuses them. */
  function send<T>(method: string, path: string, body?: unknown): Promise<T> {
    return request<T>(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
  }

  const del = (path: string) => request<void>(path, { method: "DELETE" });
  const enc = encodeURIComponent;

  return {
    health: () => request<HealthResponse>("/healthz"),

    signInWithGoogle: (idToken: string) =>
      send<{ user: User }>("POST", "/api/auth/google", { idToken }).then((r) => r.user),
    startDemo: () => send<{ user: User }>("POST", "/api/demo/session").then((r) => r.user),
    logout: () => send<void>("POST", "/api/auth/logout"),
    me: () => request<{ user: User }>("/api/me").then((r) => r.user),
    updateMe: (
      patch: Partial<Pick<User, "displayName" | "locale" | "timezone" | "permitStatus">>,
    ) => send<{ user: User }>("PATCH", "/api/me", patch).then((r) => r.user),

    listJobs: () => request<{ jobs: Job[] }>("/api/jobs").then((r) => r.jobs),
    createJob: (job: JobInput) => send<{ job: Job }>("POST", "/api/jobs", job).then((r) => r.job),
    updateJob: (id: string, patch: Partial<JobInput & { archived: boolean }>) =>
      send<{ job: Job }>("PATCH", `/api/jobs/${enc(id)}`, patch).then((r) => r.job),
    /** Fails with 409 job_has_shifts while the job has shifts: archive it instead. */
    deleteJob: (id: string) => del(`/api/jobs/${enc(id)}`),

    listBranches: (jobId: string) =>
      request<{ branches: Branch[] }>(`/api/jobs/${enc(jobId)}/branches`).then((r) => r.branches),
    createBranch: (jobId: string, branch: BranchInput) =>
      send<{ branch: Branch }>("POST", `/api/jobs/${enc(jobId)}/branches`, branch).then(
        (r) => r.branch,
      ),
    updateBranch: (
      jobId: string,
      id: string,
      patch: Partial<BranchInput & { archived: boolean }>,
    ) =>
      send<{ branch: Branch }>("PATCH", `/api/jobs/${enc(jobId)}/branches/${enc(id)}`, patch).then(
        (r) => r.branch,
      ),
    deleteBranch: (jobId: string, id: string) => del(`/api/jobs/${enc(jobId)}/branches/${enc(id)}`),

    /** Shifts overlapping the Tokyo days from..to (inclusive). */
    listShifts: (from: DateString, to: DateString) =>
      request<{ shifts: Shift[] }>(`/api/shifts?from=${enc(from)}&to=${enc(to)}`).then(
        (r) => r.shifts,
      ),
    createShift: (shift: ShiftInput) =>
      send<{ shift: Shift }>("POST", "/api/shifts", shift).then((r) => r.shift),
    updateShift: (id: string, patch: Partial<ShiftInput>) =>
      send<{ shift: Shift }>("PATCH", `/api/shifts/${enc(id)}`, patch).then((r) => r.shift),
    deleteShift: (id: string) => del(`/api/shifts/${enc(id)}`),

    getLimits: () =>
      request<{ limits: LimitSettings }>("/api/settings/limits").then((r) => r.limits),
    updateLimits: (limits: LimitSettingsInput) =>
      send<{ limits: LimitSettings }>("PUT", "/api/settings/limits", limits).then((r) => r.limits),

    listVacations: () =>
      request<{ vacations: VacationPeriod[] }>("/api/vacations").then((r) => r.vacations),
    createVacation: (v: VacationInput) =>
      send<{ vacation: VacationPeriod }>("POST", "/api/vacations", v).then((r) => r.vacation),
    /** Edit one of the user's own vacation periods; send only the fields that change. */
    updateVacation: (id: string, patch: Partial<VacationInput>) =>
      send<{ vacation: VacationPeriod }>("PATCH", `/api/vacations/${enc(id)}`, patch).then(
        (r) => r.vacation,
      ),
    deleteVacation: (id: string) => del(`/api/vacations/${enc(id)}`),

    /** Dashboard status for a day (default: today in the user's time zone). */
    status: (date?: DateString) =>
      request<{ status: DashboardStatus }>(
        date ? `/api/status?date=${enc(date)}` : "/api/status",
      ).then((r) => r.status),
    /** Per-day totals, status and hours left, and the stretches over a limit; at most 62 days. */
    calendar: (from: DateString, to: DateString) =>
      request<CalendarRange>(`/api/calendar?from=${enc(from)}&to=${enc(to)}`),
    /** For each coming shift in these days: what leaving it out would do. Nothing is changed. */
    fixOptions: (from: DateString, to: DateString) =>
      request<{ options: FixOption[] }>(`/api/calendar/fix?from=${enc(from)}&to=${enc(to)}`).then(
        (r) => r.options,
      ),
    /** "Can I take this shift?" Nothing is saved. */
    checkShift: (input: ShiftCheckInput) =>
      send<{ check: ShiftCheck }>("POST", "/api/check-shift", input).then((r) => r.check),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * If err is the API refusing a shift because it overlaps existing shifts,
 * returns those shifts (for the "You already have a shift at this time"
 * warning); otherwise null.
 */
export function overlapConflicts(err: unknown): ShiftConflict[] | null {
  if (err instanceof ApiError && err.code === "overlapping_shift") {
    const c = err.details.conflicts;
    return Array.isArray(c) ? (c as ShiftConflict[]) : [];
  }
  return null;
}
