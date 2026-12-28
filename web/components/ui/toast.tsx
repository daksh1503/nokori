"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { sparrowSprites } from "@/lib/pixel/sprites";

const sparrow = () => sparrowSprites()[0];

type Toast = {
  id: number;
  kind: "success" | "error";
  message: ReactNode;
  action?: { label: ReactNode; run: () => void };
};

/** How long a message stays: longer when there is something to do or to fix. */
const PLAIN_MS = 4000;
const ACTION_MS = 8000;

const ToastContext = createContext<((t: Omit<Toast, "id">) => void) | null>(null);

/** Short messages ("Shift saved", with Undo), announced politely. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);
  const push = useCallback((toast: Omit<Toast, "id">) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((ts) => [...ts.slice(-1), { ...toast, id }]);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="toasts pointer-events-none flex flex-col items-center gap-1 p-1 pt-[max(4px,env(safe-area-inset-top))] pb-[max(4px,env(safe-area-inset-bottom))]"
      >
        {toasts.map((x) => (
          <ToastBox key={x.id} toast={x} onDone={() => dismiss(x.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastBox({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  const t = useTranslations("Common");
  // It waits while someone reads it with the pointer or keyboard on it.
  const [held, setHeld] = useState(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const ms = toast.kind === "error" || toast.action ? ACTION_MS : PLAIN_MS;
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => done.current(), ms);
    return () => clearTimeout(timer);
  }, [held, ms]);

  const error = toast.kind === "error";
  return (
    <div
      role={error ? "alert" : "status"}
      data-toast=""
      className="panel pointer-events-auto flex w-full max-w-[34rem] animate-rise items-center gap-2"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {error ? (
        <PixelIcon name="alert" className="text-status-over" />
      ) : (
        <Sprite pic={sparrow} lit />
      )}
      <span className="min-w-0 flex-1 font-bold">{toast.message}</span>
      {toast.action ? (
        <button
          type="button"
          className="btn"
          onClick={() => {
            toast.action?.run();
            onDone();
          }}
        >
          {toast.action.label}
        </button>
      ) : null}
      <button
        type="button"
        className="btn size-12 !p-0 !pb-1"
        aria-label={t("close")}
        onClick={onDone}
      >
        <PixelIcon name="close" />
      </button>
    </div>
  );
}

export function useToast() {
  const v = useContext(ToastContext);
  if (!v) throw new Error("useToast: missing <ToastProvider>");
  return v;
}
