"use client";

import { createContext, useContext } from "react";

import type { User } from "@/lib/api";
import { todayIn } from "@/lib/dates";

export const UserContext = createContext<User | null>(null);

/** The signed-in user (only inside <AuthGate>). */
export function useUser(): User {
  const u = useContext(UserContext);
  if (!u) throw new Error("useUser: outside <AuthGate>");
  return u;
}

/** Today's date in the user's time zone. */
export function useToday(): string {
  return todayIn(useUser().timezone);
}
