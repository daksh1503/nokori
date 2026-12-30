"use client";

import type { LimitSettings } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

type Change = Partial<Pick<LimitSettings, "mode" | "safetyBufferMinutes">>;

/**
 * Changes one part of the limit settings; the hours everywhere follow. The API
 * takes all settings at once, so each change waits for the one before it and
 * starts from what the server has now: an older copy would undo that one.
 */
export function useChangeLimits(): (change: Change) => Promise<void> {
  const api = useApi();
  const cache = useCache();
  return (change) =>
    cache.inTurn("limits", () =>
      cache.change(["limits", "status", "calendar"], async () => {
        const now = await api.getLimits();
        const saved = await api.updateLimits({
          mode: now.mode,
          classWindowCapMinutes: now.classWindowCapMinutes,
          vacationWindowCapMinutes: now.vacationWindowCapMinutes,
          vacationDailyCapMinutes: now.vacationDailyCapMinutes,
          safetyBufferMinutes: now.safetyBufferMinutes,
          ...change,
        });
        cache.update<LimitSettings>("limits", () => saved);
      }),
    );
}
