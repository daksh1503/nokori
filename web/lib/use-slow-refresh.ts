"use client";

import { useEffect, useState } from "react";

import type { QueryResult } from "./query";

/** Shorter than this nobody reads the old hours as the new ones. */
const SLOW_MS = 800;

/**
 * True when known answers have been asked for again, as after a change, and the
 * new ones take their time: until they are here the old hours may be wrong.
 */
function useSlowRefresh(queries: Pick<QueryResult<unknown>, "refreshing">[]): boolean {
  const refreshing = queries.some((q) => q.refreshing);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!refreshing) return;
    const timer = setTimeout(() => setLate(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [refreshing]);
  return refreshing && late;
}

/** What a screen may say about hours it has shown before. */
export type Freshness =
  | "known"
  /** New hours are on their way and take their time. */
  | "counting"
  /** The new hours did not come. It stays so while they are asked for again. */
  | "old";

export type Question = Pick<QueryResult<unknown>, "data" | "error" | "refreshing">;

/** Whether the hours of these answers may still be shown. Only "known" ones may. */
export function useFreshness(queries: Question[]): Freshness {
  // Answers that failed to load again. While they are asked for the error is
  // gone, but the old answer is still the old one.
  const [outdated, setOutdated] = useState<ReadonlySet<unknown>>(new Set());
  const failed = queries.filter((q) => q.error && q.data !== undefined).map((q) => q.data);
  if (failed.some((data) => !outdated.has(data))) setOutdated(new Set([...outdated, ...failed]));
  const isOld = queries.some((q) => q.data !== undefined && (q.error || outdated.has(q.data)));
  const isSlow = useSlowRefresh(queries);
  return isOld ? "old" : isSlow ? "counting" : "known";
}
