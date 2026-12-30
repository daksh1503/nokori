"use client";

import { useEffect } from "react";

import type { DateString } from "./api";
import { rangeOf } from "./calendar";
import { usePrefetch } from "./query";
import { shiftsKey } from "./shifts";

/** Loads what the calendar needs to show the month around a date. */
export function prefetchMonth(prefetch: ReturnType<typeof usePrefetch>, anchor: DateString) {
  const { from, to, shiftsFrom } = rangeOf(anchor);
  prefetch(`calendar:${from}:${to}`, (api) => api.calendar(from, to));
  prefetch(shiftsKey(shiftsFrom, to), (api) => api.listShifts(shiftsFrom, to));
}

/**
 * Loads what the other pages open with, a moment after the first one, so they
 * arrive complete instead of filling in while they slide into place.
 */
export function useLoadAhead(today: DateString, afterMs = 600) {
  const prefetch = usePrefetch();
  useEffect(() => {
    const timer = setTimeout(() => {
      prefetchMonth(prefetch, today);
      prefetch("jobs", (api) => api.listJobs());
      prefetch("limits", (api) => api.getLimits());
      prefetch("vacations", (api) => api.listVacations());
    }, afterMs);
    return () => clearTimeout(timer);
  }, [prefetch, today, afterMs]);
}
