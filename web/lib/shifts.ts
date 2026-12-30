"use client";

import { useCallback } from "react";

import type { Shift, ShiftInput } from "./api";
import { addDays } from "./dates";
import { useApi, useCache } from "./query";

/** Cache key for the shifts on local days from..to. */
export const shiftsKey = (from: string, to: string) => `shifts:${from}:${to}`;

/** Every answer that a change to a shift makes old. */
const HOURS = ["shifts", "status", "calendar"];

function inKeyRange(key: string, date: string) {
  const [, from, to] = key.split(":");
  return !!from && !!to && date >= from && date <= to;
}

const byStart = (a: Shift, b: Shift) => (a.date + a.start).localeCompare(b.date + b.start);

const hasSameTimes = (a: Shift, b: ShiftInput) =>
  a.date === b.date &&
  a.start === b.start &&
  a.end === b.end &&
  a.breakMinutes === (b.breakMinutes ?? 0);

/** What the UI shows for a shift before the server has answered. */
function draft(input: ShiftInput, id: string, base?: Shift): Shift {
  const now = new Date().toISOString();
  const endsNextDay = input.end <= input.start;
  // Near enough for the order of the list until the server's answer replaces it.
  const at = (date: string, time: string) => `${date}T${time}:00.000Z`;
  return {
    id,
    jobId: input.jobId,
    branchId: input.branchId ?? null,
    date: input.date,
    start: input.start,
    end: input.end,
    endsNextDay,
    breakMinutes: input.breakMinutes ?? 0,
    // The engine counts it. 0 until then: not known.
    workedMinutes: base && hasSameTimes(base, input) ? base.workedMinutes : 0,
    startAt: at(input.date, input.start),
    endAt: at(endsNextDay ? addDays(input.date, 1) : input.date, input.end),
    source: base?.source ?? "manual",
    note: input.note ?? "",
    createdAt: base?.createdAt ?? now,
    updatedAt: now,
  };
}

/**
 * Creating, editing and deleting shifts with optimistic updates (SPEC §12.3):
 * cached lists change at once, then everything that depends on shifts
 * (status, calendar) is refetched. On failure the lists are refetched (which
 * rolls the change back) and the error is rethrown for the caller to show.
 */
export function useShiftMutations() {
  const api = useApi();
  const cache = useCache();

  /** Runs one change. From its start until the new answers are here, all hours count as old. */
  const change = useCallback(<T>(work: () => Promise<T>) => cache.change(HOURS, work), [cache]);

  const create = useCallback(
    async (input: ShiftInput) => {
      const temp = draft(input, `pending-${Date.now()}`);
      cache.update<Shift[]>("shifts", (list, key) =>
        inKeyRange(key, input.date) ? [...list, temp].sort(byStart) : list,
      );
      return change(() => api.createShift(input));
    },
    [api, cache, change],
  );

  const update = useCallback(
    async (prev: Shift, input: ShiftInput) => {
      const next = draft(input, prev.id, prev);
      cache.update<Shift[]>("shifts", (list, key) => {
        const rest = list.filter((s) => s.id !== prev.id);
        return inKeyRange(key, input.date) ? [...rest, next].sort(byStart) : rest;
      });
      return change(() => api.updateShift(prev.id, input));
    },
    [api, cache, change],
  );

  const remove = useCallback(
    async (shift: Shift) => {
      cache.update<Shift[]>("shifts", (list) => list.filter((s) => s.id !== shift.id));
      await change(() => api.deleteShift(shift.id));
    },
    [api, cache, change],
  );

  return { create, update, remove };
}

/** The fields needed to recreate a shift (for Undo after delete). */
export function shiftToInput(s: Shift): ShiftInput {
  return {
    jobId: s.jobId,
    branchId: s.branchId,
    date: s.date,
    start: s.start,
    end: s.end,
    breakMinutes: s.breakMinutes,
    note: s.note,
  };
}
