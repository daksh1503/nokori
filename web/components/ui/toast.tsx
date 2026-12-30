"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { sparrowSprites } from "@/lib/pixel/sprites";

import { toastsTop } from "./toast-place";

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

type Toasts = { push: (t: Omit<Toast, "id">) => void; clear: () => void };

const ToastContext = createContext<Toasts | null>(null);

/** A message takes its keys away with it; the focus then goes to the heading of what is open. */
function keepFocus() {
  requestAnimationFrame(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const heading =
      document.querySelector<HTMLElement>("[data-sheet] h2") ??
      document.querySelector<HTMLElement>("h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
}

/**
 * Finds the messages a place where they cover neither an answer nor a key: at the
 * lower edge of what is marked with `data-toasts-low` (the street on Home), else
 * at the top. A sheet makes itself smaller by their height (`--toasts`).
 */
function usePlace(region: RefObject<HTMLDivElement | null>, isShown: boolean) {
  useEffect(() => {
    const box = region.current;
    if (!isShown || !box || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement.style;
    let standsIn: Element | null = null;
    const place = () => {
      const edge = document.querySelector("[data-toasts-low]");
      // The edge moves when what it belongs to grows or shrinks, or with another screen.
      const holder = edge?.parentElement ?? null;
      if (holder !== standsIn) {
        if (standsIn) sizes.unobserve(standsIn);
        if (holder) sizes.observe(holder);
        standsIn = holder;
      }
      const top = toastsTop(edge?.getBoundingClientRect(), box.offsetHeight, window.innerHeight);
      root.setProperty("--toasts", `${box.offsetHeight}px`);
      root.setProperty("--toasts-top", `${top}px`);
    };
    const sizes = new ResizeObserver(place);
    sizes.observe(box);
    sizes.observe(document.body);
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      sizes.disconnect();
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      root.removeProperty("--toasts");
      root.removeProperty("--toasts-top");
    };
  }, [region, isShown]);
}

/** Short messages ("Shift saved", with Undo), announced politely. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const region = useRef<HTMLDivElement>(null);
  usePlace(region, toasts.length > 0);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);
  const push = useCallback((toast: Omit<Toast, "id">) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((ts) => [...ts.slice(-1), { ...toast, id }]);
  }, []);
  // An error stays: it often is the reason why the sheet opens again.
  const clear = useCallback(() => setToasts((ts) => ts.filter((x) => x.kind === "error")), []);
  const value = useMemo(() => ({ push, clear }), [push, clear]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        ref={region}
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
            keepFocus();
          }}
        >
          {toast.action.label}
        </button>
      ) : null}
      <button
        type="button"
        className="btn size-12 !p-0 !pb-1"
        aria-label={t("close")}
        onClick={() => {
          onDone();
          keepFocus();
        }}
      >
        <PixelIcon name="close" />
      </button>
    </div>
  );
}

export function useToast() {
  const v = useContext(ToastContext);
  if (!v) throw new Error("useToast: missing <ToastProvider>");
  return v.push;
}

/** For a sheet that opens: an older message would lie over its keys. */
export const useClearToasts = () => useContext(ToastContext)?.clear;
