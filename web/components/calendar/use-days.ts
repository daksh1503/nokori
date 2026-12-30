"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

import type { CalendarDay, CalendarRange, DateString, Shift } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { useCache, useQuery } from "@/lib/query";
import { shiftsKey } from "@/lib/shifts";
import { useFreshness, type Freshness, type Question } from "@/lib/use-slow-refresh";

import { joinAnswers, questionsFor, questionsForShifts, type Days } from "./days";

/** No answer is as new as this: it was already out of date when it was kept. */
const OUTDATED = -1;

/**
 * Keeps the last answer while a wider range loads, so the map never goes empty.
 * `isSettled`: nothing of it failed or is being asked for again. Only such an answer
 * holds all changes until now. `isOutdated`: hours were changed that it does not hold.
 */
function useLast<T>(
  value: T | undefined,
  isSettled: boolean,
): { last: T | undefined; isOutdated: boolean } {
  const cache = useCache();
  const count = () => cache.changesOf("calendar");
  const changes = useSyncExternalStore(cache.subscribe, count, count);
  const holds = isSettled ? changes : OUTDATED;
  const [kept, setKept] = useState({ value, changes: holds });
  if (value !== undefined && (value !== kept.value || (isSettled && kept.changes !== holds)))
    setKept({ value, changes: holds });
  if (value !== undefined) return { last: value, isOutdated: false };
  const isOutdated = kept.changes !== changes || cache.isSaving("calendar");
  return { last: kept.value, isOutdated };
}

export type LoadedDays = {
  range: Days;
  calendar: CalendarRange;
  shifts: Shift[];
  /** Another object with every new answer about the hours. */
  answer: object;
};

/** A day that is over has no time left, also when the server's midnight comes a moment later. */
const asOf = (days: CalendarDay[], today: DateString): CalendarDay[] =>
  days.map((d) => (d.date < today && d.left ? { ...d, left: null } : d));

const withoutHours = (day: CalendarDay): CalendarDay => ({ ...day, minutes: 0, left: null });

/** Hours that may be out of date are not shown: no signs, and nothing about a limit. */
export function hoursIf<T extends CalendarRange>(freshness: Freshness, calendar: T): T {
  if (freshness === "known") return calendar;
  return { ...calendar, days: calendar.days.map(withoutHours), over: [] };
}

/**
 * The days from..to with their shifts, and the shifts of the night before the first
 * day. What is left belongs to one `today`: after midnight everything is asked again.
 * `rules`: the limits and vacations the words beside the hours come from.
 */
export function useDays({ from, to }: Days, today: DateString, rules: Question[] = []) {
  const calendar = useQuery(`calendar:${from}:${to}:${today}`, async (api) => {
    const answers = await Promise.all(
      questionsFor({ from, to }).map((q) => api.calendar(q.from, q.to)),
    );
    const { days, over } = joinAnswers(answers);
    return { range: { from, to }, today, days: asOf(days, today), over };
  });
  const before = addDays(from, -1);
  const shifts = useQuery(shiftsKey(before, to), async (api) => {
    const lists = await Promise.all(
      questionsForShifts({ from: before, to }).map((q) => api.listShifts(q.from, q.to)),
    );
    return lists.flat();
  });
  // Both or neither: new days without their shifts would look free.
  const [days, list] = [calendar.data, shifts.data];
  const fresh = useMemo(
    () => days && list && { ...days, calendar: days, shifts: list, answer: days },
    [days, list],
  );
  const known = useFreshness([calendar, shifts, ...rules]);
  const { last, isOutdated } = useLast(
    fresh,
    ![calendar, shifts].some((q) => q.refreshing || q.error),
  );
  // Yesterday's hours are not today's, however fresh they are.
  const isYesterdays = last !== undefined && last.today !== today;
  const failed = calendar.error ?? shifts.error;
  const freshness = !(isYesterdays || isOutdated) ? known : failed ? "old" : "counting";
  const loaded = useMemo(
    (): LoadedDays | undefined => last && { ...last, calendar: hoursIf(freshness, last.calendar) },
    [last, freshness],
  );
  return {
    loaded,
    freshness,
    /** The answer is older than the question. */
    loading: calendar.loading || shifts.loading,
    error: failed,
    retry: () => {
      for (const q of [calendar, shifts]) if (q.error) q.refetch();
    },
  };
}
