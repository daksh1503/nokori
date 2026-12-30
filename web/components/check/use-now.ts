"use client";

import { useEffect, useState } from "react";

import { useQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { useReturn } from "@/lib/use-return";

import { momentIn, type Moment } from "./question";

const REFRESH_MS = 20_000;
const DEFAULT_ZONE = "Asia/Tokyo";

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

/** The limit mode: undefined while it is not known, with the reason when it did not load. */
export function useMode() {
  const { data, error, refetch } = useQuery("limits", (api) => api.getLimits());
  return { mode: data?.mode, error: data ? undefined : error, retry: refetch };
}
