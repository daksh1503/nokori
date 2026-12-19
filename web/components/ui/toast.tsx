"use client";

import { CheckCircle2, AlertTriangle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type Toast = {
  id: number;
  kind: "success" | "error";
  message: ReactNode;
  action?: { label: ReactNode; run: () => void };
};

const ToastContext = createContext<((t: Omit<Toast, "id">) => void) | null>(null);

/** Short-lived messages ("Shift saved", "Couldn't save: …"), announced politely. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const t = useTranslations("Common");
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (toast: Omit<Toast, "id">) => {
      const id = Date.now() + Math.random();
      setToasts((ts) => [...ts.slice(-2), { ...toast, id }]);
      setTimeout(() => dismiss(id), toast.kind === "error" ? 8000 : 4000);
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
      >
        {toasts.map((x) => (
          <div
            key={x.id}
            role={x.kind === "error" ? "alert" : "status"}
            className="animate-sheet pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-sm text-background shadow-card"
          >
            {x.kind === "error" ? (
              <AlertTriangle className="size-5 shrink-0 text-over-soft" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-5 shrink-0 text-accent-soft" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1">{x.message}</span>
            {x.action ? (
              <button
                type="button"
                className="min-h-11 rounded-lg px-2 font-semibold underline underline-offset-2"
                onClick={() => {
                  x.action?.run();
                  dismiss(x.id);
                }}
              >
                {x.action.label}
              </button>
            ) : null}
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-lg"
              aria-label={t("close")}
              onClick={() => dismiss(x.id)}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const v = useContext(ToastContext);
  if (!v) throw new Error("useToast: missing <ToastProvider>");
  return v;
}
