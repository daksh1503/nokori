"use client";

import type { ReactNode } from "react";

import { ToastProvider } from "@/components/ui/toast";
import { DataProvider } from "@/lib/query";

/** Client-side providers for every page: API client + cache, and toasts. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <DataProvider>
      <ToastProvider>{children}</ToastProvider>
    </DataProvider>
  );
}
