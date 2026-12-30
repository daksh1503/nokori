"use client";

import { useCallback } from "react";

import { ApiError, type User } from "./api";
import { useApi, useCache, useQuery } from "./query";
import { clearPreferences } from "./storage";

export type SessionState =
  | { status: "loading"; user?: undefined }
  | { status: "signedOut"; user?: undefined }
  | { status: "error"; user?: undefined; error: unknown; retry: () => void }
  | { status: "signedIn"; user: User };

/**
 * 401: nobody is signed in. 404: this site has no API behind it, only the demo in
 * the browser, so nobody can be. The API itself never says 404 to this question.
 */
const isNobody = (error: unknown) =>
  error instanceof ApiError && (error.status === 401 || error.status === 404);

/** The signed-in user, from GET /api/me. */
export function useSession(): SessionState {
  const { data, error, loading, refetch } = useQuery("me", (api) => api.me());
  if (loading) return { status: "loading" };
  if (isNobody(error)) return { status: "signedOut" };
  if (error) return { status: "error", error, retry: refetch };
  if (!data) return { status: "loading" };
  return { status: "signedIn", user: data };
}

/** Signs out: ends the session on the server and forgets everything cached. */
export function useSignOut() {
  const api = useApi();
  const cache = useCache();
  return useCallback(async () => {
    try {
      await api.logout();
    } finally {
      clearPreferences();
      cache.clear();
    }
  }, [api, cache]);
}
