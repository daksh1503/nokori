"use client";

import { useCallback } from "react";

import type { Shift, ShiftInput } from "./api";
import { useApi, useCache } from "./query";

/** Cache key for the shifts on local days from..to. */
export const shiftsKey = (from: string, to: string) => `shifts:${from}:${to}`;

/** Cache key for the figures of a day: they all count from today. */
export const statusKey = (today: string) => `status:${today}`;

function inKeyRange(key: string, date: string) {
  const [, from, to] = key.split(":");
  return !!from && !!to && date >= from && date <= to;
}

const byStart = (a: Shift, b: Shift) => (a.date + a.start).localeCompare(b.date + b.start);

/** What the UI shows for a shift before the server has answered. */
function draft(input: ShiftInput, id: string, base?: Shift): Shift {
  const now = new Date().toISOString();
  const same =
    !!base &&
    base.date === input.date &&
    base.start === input.start &&
    base.end === input.end &&
    base.breakMinutes === (input.breakMinutes ?? 0);
  return {
    id,
    jobId: input.jobId,
    branchId: input.branchId ?? null,
    date: input.date,
    start: input.start,
    end: input.end,
    endsNextDay: input.end <= input.start,
    breakMinutes: input.breakMinutes ?? 0,
    // Unknown until the server answers (the rules engine works them out). Old
    // hours or instants must not stand beside new times; "" is no instant.
    workedMinutes: same ? base.workedMinutes : 0,
    startAt: same ? base.startAt : "",
    endAt: same ? base.endAt : "",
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

  const refresh = useCallback(() => cache.invalidate("shifts", "status", "calendar"), [cache]);

  const create = useCallback(
    async (input: ShiftInput) => {
      const temp = draft(input, `pending-${Date.now()}`);
      cache.update<Shift[]>("shifts", (list, key) =>
        inKeyRange(key, input.date) ? [...list, temp].sort(byStart) : list,
      );
      try {
        return await api.createShift(input);
      } finally {
        refresh();
      }
    },
    [api, cache, refresh],
  );

  const update = useCallback(
    async (prev: Shift, input: ShiftInput) => {
      const next = draft(input, prev.id, prev);
      cache.update<Shift[]>("shifts", (list, key) => {
        const rest = list.filter((s) => s.id !== prev.id);
        return inKeyRange(key, input.date) ? [...rest, next].sort(byStart) : rest;
      });
      try {
        return await api.updateShift(prev.id, input);
      } finally {
        refresh();
      }
    },
    [api, cache, refresh],
  );

  const remove = useCallback(
    async (shift: Shift) => {
      cache.update<Shift[]>("shifts", (list) => list.filter((s) => s.id !== shift.id));
      try {
        await api.deleteShift(shift.id);
      } finally {
        refresh();
      }
    },
    [api, cache, refresh],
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
