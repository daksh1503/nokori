"use client";

import { useRef, useState } from "react";

import { useSaving } from "@/components/settings/use-saving";
import type { LimitSettings, PermitStatus, User } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

export type Answer<T> = {
  /** What was picked here; null: nothing yet. */
  picked: T | null;
  pick: (value: T) => void;
  /** Waits until the last pick is saved, and tries again if it was refused. */
  keep: () => Promise<boolean>;
  saved: boolean;
  refused?: string;
};

/**
 * An answer that is saved as soon as it is picked, so no way out of the screen
 * can lose it. Saves run one after the other: the last pick wins.
 */
export function useAnswer<T>(send: (value: T) => Promise<void>): Answer<T> {
  const saving = useSaving();
  const [picked, setPicked] = useState<T | null>(null);
  const last = useRef<T | null>(null);
  const line = useRef<Promise<boolean>>(Promise.resolve(true));

  const save = (value: T) => {
    line.current = line.current.then(() => saving.run(() => send(value)));
    return line.current;
  };
  return {
    picked,
    pick: (value) => {
      last.current = value;
      setPicked(value);
      void save(value);
    },
    keep: async () => (await line.current) || last.current === null || save(last.current),
    saved: saving.saved,
    refused: saving.elsewhere(),
  };
}

export function usePermitAnswer(): Answer<PermitStatus> {
  const api = useApi();
  const cache = useCache();
  return useAnswer(async (permitStatus) => {
    const user = await api.updateMe({ permitStatus });
    cache.update<User>("me", () => user);
  });
}

/** The buffer is one field of the limits; the others go back as they are. */
export function useBufferAnswer(limits: LimitSettings | undefined): Answer<number> {
  const api = useApi();
  const cache = useCache();
  return useAnswer(async (safetyBufferMinutes) => {
    if (!limits) return;
    const saved = await api.updateLimits({
      mode: limits.mode,
      classWindowCapMinutes: limits.classWindowCapMinutes,
      vacationWindowCapMinutes: limits.vacationWindowCapMinutes,
      vacationDailyCapMinutes: limits.vacationDailyCapMinutes,
      safetyBufferMinutes,
    });
    cache.update<LimitSettings>("limits", () => saved);
    cache.invalidate("status", "calendar");
  });
}
