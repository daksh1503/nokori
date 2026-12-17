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

/** Error envelope returned by every API error: { error: { code, message } }. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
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
      try {
        const body = (await res.json()) as { error?: { code?: string; message?: string } };
        code = body.error?.code ?? code;
        message = body.error?.message ?? message;
      } catch {
        // Non-JSON error body; keep the defaults.
      }
      throw new ApiError(res.status, code, message);
    }
    return (await res.json()) as T;
  }

  return {
    health: () => request<HealthResponse>("/healthz"),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
