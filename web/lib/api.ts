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

type FetchLike = typeof fetch;

export type ApiClientOptions = {
  baseUrl?: string;
  fetch?: FetchLike;
};

export function createApiClient(opts: ApiClientOptions = {}) {
  const baseUrl = (opts.baseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
  const doFetch: FetchLike = opts.fetch ?? ((...args) => fetch(...args));

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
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
    getShift: (id: string) =>
      request<{ shift: Shift }>(`/api/shifts/${enc(id)}`).then((r) => r.shift),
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
