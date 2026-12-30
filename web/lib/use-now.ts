"use client";

import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;

/** The moment, to the minute: a shift that ends closes its shop, and the evening comes. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), MINUTE_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
