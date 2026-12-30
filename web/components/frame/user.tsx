"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

import type { User } from "@/lib/api";
import { todayIn } from "@/lib/dates";

export const UserContext = createContext<User | null>(null);

/** The signed-in user (only inside <AuthGate>). */
export function useUser(): User {
  const u = useContext(UserContext);
  if (!u) throw new Error("useUser: outside <AuthGate>");
  return u;
}

const MINUTE_MS = 60_000;

function everyMinute(look: () => void) {
  const timer = window.setInterval(look, MINUTE_MS);
  // A phone that slept through midnight looks at once.
  document.addEventListener("visibilitychange", look);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", look);
  };
}

/** Today's date in the user's time zone. At midnight, everything that uses it follows. */
export function useToday(): string {
  const { timezone } = useUser();
  const today = () => todayIn(timezone);
  return useSyncExternalStore(everyMinute, today, today);
}
