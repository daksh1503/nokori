"use client";

import { useEffect, type ReactNode } from "react";

import { ToastProvider } from "@/components/ui/toast";
import { DataProvider } from "@/lib/query";
import { applyTheme, readThemeChoice, subscribeTheme } from "@/lib/theme";
import { useFocusOnTap } from "@/lib/use-focus-on-tap";

/** Client-side providers for every page: API client + cache, and toasts. */
export function Providers({ children }: { children: ReactNode }) {
  useFocusOnTap();
  // Keep the theme in step with the device ("match device") and other tabs
  // on every page, not only where the theme switch is shown.
  useEffect(() => {
    applyTheme(readThemeChoice());
    return subscribeTheme(() => undefined);
  }, []);
  return (
    <DataProvider>
      <ToastProvider>{children}</ToastProvider>
    </DataProvider>
  );
}
