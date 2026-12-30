"use client";

import { useEffect, useMemo, useState } from "react";

import type { CalendarDay, CalendarRange, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";
import { useFreshness, type Freshness } from "@/lib/use-slow-refresh";

import { joinAnswers, questionsFor, type Days } from "./days";

/** Keeps the last answer while a wider range loads, so the map never goes empty. */
export function useLast<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}

export type LoadedDays = { range: Days; calendar: CalendarRange; shifts: Shift[] };

const withoutHours = (day: CalendarDay): CalendarDay => ({ ...day, minutes: 0, left: null });

/** Hours that may be out of date are not shown: no signs, and nothing about a limit. */
export function hoursIf<T extends CalendarRange>(freshness: Freshness, calendar: T): T {
  if (freshness === "known") return calendar;
  return { ...calendar, days: calendar.days.map(withoutHours), over: [] };
}

/** The days from..to with their shifts, and the shifts of the night before the first day. */
export function useDays({ from, to }: Days) {
  const calendar = useQuery(`calendar:${from}:${to}`, async (api) => {
    const answers = await Promise.all(
      questionsFor({ from, to }).map((q) => api.calendar(q.from, q.to)),
    );
    return { range: { from, to }, ...joinAnswers(answers) };
  });
  const before = addDays(from, -1);
  const shifts = useQuery(shiftsKey(before, to), (api) => api.listShifts(before, to));
  // Both or neither: new days without their shifts would look free.
  const [days, list] = [calendar.data, shifts.data];
  const fresh = useMemo(
    (): LoadedDays | undefined =>
      days && list && { range: days.range, calendar: days, shifts: list },
    [days, list],
  );
  const freshness = useFreshness([calendar, shifts]);
  const last = useLast(fresh);
  const loaded = useMemo(
    () => last && { ...last, calendar: hoursIf(freshness, last.calendar) },
    [last, freshness],
  );
  return {
    loaded,
    freshness,
    /** The answer is older than the question. */
    loading: calendar.loading || shifts.loading,
    error: calendar.error ?? shifts.error,
    retry: () => {
      for (const q of [calendar, shifts]) if (q.error) q.refetch();
    },
  };
}

const MINUTE_MS = 60_000;

/** The moment, to the minute: a shift that ends closes its shop. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
