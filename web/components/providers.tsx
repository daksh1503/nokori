"use client";

import { useEffect, type ReactNode } from "react";

import { ToastProvider } from "@/components/ui/toast";
import { TownProvider } from "@/components/town/town";
import { ANNOUNCER_ID } from "@/lib/announce";
import { DataProvider } from "@/lib/query";
import { applyTheme, readThemeChoice, subscribeTheme } from "@/lib/theme";
import { useFocusOnTap } from "@/lib/use-focus-on-tap";

/** Client-side providers for every page: API client + cache, and toasts. */
export function Providers({ children }: { children: ReactNode }) {
  // Keep the theme in step with the device ("match device") and other tabs
  // on every page, not only where the theme switch is shown.
  useEffect(() => {
    applyTheme(readThemeChoice());
    return subscribeTheme(() => undefined);
  }, []);
  useFocusOnTap();
  return (
    <DataProvider>
      <ToastProvider>
        <TownProvider>{children}</TownProvider>
      </ToastProvider>
      {/* aria-live itself, not only the role: Radix hides everything else behind an open sheet. */}
      <div id={ANNOUNCER_ID} role="status" aria-live="polite" className="sr-only" />
    </DataProvider>
  );
}
