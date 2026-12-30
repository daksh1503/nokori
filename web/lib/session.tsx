"use client";

import { useCallback, useSyncExternalStore } from "react";

import { ApiError, type User } from "./api";
import { useCache, useQuery } from "./query";

export type SessionState =
  | { status: "loading"; user?: undefined; retry: () => void }
  /** `was`: who was signed in until now, when the session ended while the app was open. */
  | { status: "signedOut"; user?: undefined; was?: User }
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
  if (loading) return { status: "loading", retry: refetch };
  if (isNobody(error)) return { status: "signedOut", was: data };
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
