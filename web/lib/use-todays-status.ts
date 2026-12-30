"use client";

import { useEffect, useState } from "react";

import type { DateString } from "./api";
import { useQuery } from "./query";

const ASK_DAY_AGAIN_MS = 30_000;

/**
 * The hours of today. "Today" is the server's word. While it is another day than
 * here, as around midnight, its hours are not today's: they are asked for again.
 */
export function useTodaysStatus(today: DateString) {
  const status = useQuery("status", (api) => api.status());
  const isOtherDay = status.data !== undefined && status.data.date !== today;
  // When asking again does not help, the device has a wrong date.
  const [askedAgain, setAskedAgain] = useState(false);
  const { refetch } = status;
  useEffect(() => {
    if (!isOtherDay) return;
    refetch();
    const id = window.setInterval(() => {
      setAskedAgain(true);
      refetch();
    }, ASK_DAY_AGAIN_MS);
    return () => {
      window.clearInterval(id);
      setAskedAgain(false);
    };
  }, [isOtherDay, today, refetch]);
  return { status, isOtherDay, askedAgain };
}
