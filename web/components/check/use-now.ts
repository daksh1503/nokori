"use client";

import { useEffect, useState } from "react";

import { useQuery } from "@/lib/query";
import { useSession } from "@/lib/session";

import { momentIn, type Moment } from "./question";

const REFRESH_MS = 20_000;
const DEFAULT_ZONE = "Asia/Tokyo";

/** Calls `back` when the app comes into view again. `back` has to stay the same function. */
export function useReturn(back: () => void): void {
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "visible") back();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [back]);
}

/** Now on the student's clock, kept fresh while a form is open. */
export function useNow(): Moment {
  const { user } = useSession();
  const [now, setNow] = useState(() => new Date());
  const [refresh] = useState(() => () => setNow(new Date()));
  useReturn(refresh);
  useEffect(() => {
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);
  return momentIn(user?.timezone ?? DEFAULT_ZONE, now);
}

/** Whether the student may work at all. */
export function useHasPermit(): boolean {
  return useSession().user?.permitStatus !== "none";
}

/** Whether the hours are counted in Standard mode; undefined while that is not known yet. */
export function useIsStandard(): boolean | undefined {
  const limits = useQuery("limits", (api) => api.getLimits());
  return limits.loading ? undefined : limits.data?.mode === "standard";
}
