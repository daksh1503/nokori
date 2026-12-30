"use client";

import { useCallback, useSyncExternalStore } from "react";

import { ApiError, type User } from "./api";
import { useApi, useCache, useQuery } from "./query";
import { clearPreferences } from "./storage";

export type SessionState =
  | { status: "loading"; user?: undefined; retry: () => void }
  /** `was`: who was signed in until now, when the session ended while the app was open. */
  | { status: "signedOut"; user?: undefined; was?: User }
  | { status: "error"; user?: undefined; error: unknown; retry: () => void }
  | { status: "signedIn"; user: User };

/** The signed-in user, from GET /api/me (a 401 means signed out). */
export function useSession(): SessionState {
  const { data, error, loading, refetch } = useQuery("me", (api) => api.me());
  if (loading) return { status: "loading", retry: refetch };
  if (error instanceof ApiError && error.status === 401) return { status: "signedOut", was: data };
  // Asked again without an answer: who was there is still there as far as we know.
  if (data) return { status: "signedIn", user: data };
  if (error) return { status: "error", error, retry: refetch };
  return { status: "loading", retry: refetch };
}

const ENDED = "session-ended";

/** Why someone was sent to the way in: the demo or the sign-in ended, or there was none. */
export type EndedSession = "demo" | "account" | "none";

/**
 * The session is over: forgets everything of it. Only the reason stays, in the
 * memory of this page, for the sentence at the way in.
 */
export function useEndSession() {
  const cache = useCache();
  return useCallback(
    (was: User | undefined) => {
      const ended: EndedSession = was ? (was.isDemo ? "demo" : "account") : "none";
      cache.clear();
      cache.set(ENDED, ended);
    },
    [cache],
  );
}

/** The reason to say at the way in; null for someone who just comes by. */
export function useEndedSession(): EndedSession | null {
  const cache = useCache();
  const read = () => (cache.snapshot(ENDED)?.data as EndedSession | undefined) ?? null;
  return useSyncExternalStore(cache.subscribe, read, () => null);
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
