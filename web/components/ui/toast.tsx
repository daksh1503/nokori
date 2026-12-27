"use client";

import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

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
  const remove = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);
  const push = useCallback((toast: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts.slice(-2), { ...toast, id }]);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="app pointer-events-none fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
      >
        {toasts.map((x) => (
          <ToastRow key={x.id} toast={x} onGone={remove} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** How long it takes to leave (.sheet-panel in globals.css). */
const LEAVE_MS = 160;

function ToastRow({ toast, onGone }: { toast: Toast; onGone: (id: number) => void }) {
  const t = useTranslations("Common");
  const [leaving, setLeaving] = useState(false);
  // Someone reading or reaching for Undo gets the time they need.
  const [held, setHeld] = useState(false);
  const { id, kind, message, action } = toast;
  const hasAction = !!action;

  useEffect(() => {
    if (leaving) {
      const timer = setTimeout(() => onGone(id), LEAVE_MS);
      return () => clearTimeout(timer);
    }
    if (held) return;
    const timer = setTimeout(
      () => setLeaving(true),
      // Undo has to be reachable by keyboard and screen reader too.
      hasAction ? 20_000 : kind === "error" ? 8000 : 4000,
    );
    return () => clearTimeout(timer);
  }, [leaving, held, id, kind, hasAction, onGone]);

  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      data-state={leaving ? "closed" : "open"}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={`sheet-panel flex w-full max-w-md items-center gap-3 rounded-2xl bg-deck py-1.5 pr-1.5 pl-4 text-sm font-medium text-deck-ink shadow-[0_12px_32px_-8px_rgb(4_8_23/0.55)] ring-1 ring-white/14 ${leaving ? "" : "pointer-events-auto"}`}
    >
      {kind === "error" ? (
        <AlertTriangle className="size-5 shrink-0 text-deck-over" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="size-5 shrink-0 text-deck-ok" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 py-1.5">{message}</span>
      {action ? (
        <button
          type="button"
          className="min-h-11 rounded-xl bg-white/12 px-4 font-semibold transition-[background-color,transform] duration-150 hover:bg-white/20 focus-visible:outline-white! active:scale-[0.97]"
          onClick={() => {
            action.run();
            setLeaving(true);
          }}
        >
          {action.label}
        </button>
      ) : null}
      <button
        type="button"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-deck-muted transition-colors duration-150 hover:bg-white/12 hover:text-white focus-visible:outline-white!"
        aria-label={t("close")}
        onClick={() => setLeaving(true)}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast() {
  const v = useContext(ToastContext);
  if (!v) throw new Error("useToast: missing <ToastProvider>");
  return v;
}
