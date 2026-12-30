"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { sparrowSprites } from "@/lib/pixel/sprites";

import { ToastHome, toastsTop } from "./toast-place";

const sparrow = () => sparrowSprites()[0];

type Toast = {
  id: number;
  kind: "success" | "error";
  message: ReactNode;
  /** A newer message about the same thing takes the place of this one. */
  about?: string;
  action?: { label: ReactNode; run: () => void };
};

/** How long a message stays: longer when there is something to do or to fix. */
const PLAIN_MS = 4000;
const ACTION_MS = 8000;

/** Whatever a message waits for, it comes after this time. */
const LONGEST_WAIT_MS = 2500;

/** What has to be seen before a message may lie over it; null when there is nothing. */
type Wait = () => Promise<unknown> | null;

type Toasts = {
  push: (t: Omit<Toast, "id">) => void;
  clear: () => void;
  home: ToastHome | null;
  /** Returns the way to call it off. */
  waitFor: (wait: Wait) => () => void;
};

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

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Short messages ("Shift saved", with Undo), announced politely. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [home, setHome] = useState<ToastHome | null>(null);
  const nextId = useRef(0);
  const region = useRef<HTMLDivElement>(null);
  const wait = useRef<Wait | null>(null);
  const cleared = useRef(0);
  usePlace(region, toasts.length > 0);
  const findHome = useCallback((place: HTMLDivElement | null) => {
    setHome(place && new ToastHome(place));
  }, []);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);
  const push = useCallback(async (toast: Omit<Toast, "id">) => {
    nextId.current += 1;
    const id = nextId.current;
    const seen = toast.kind === "success" ? wait.current?.() : null;
    if (seen) {
      const before = cleared.current;
      await Promise.race([seen, later(LONGEST_WAIT_MS)]);
      if (before !== cleared.current) return;
    }
    setToasts((ts) => {
      const others = ts.filter((x) => !toast.about || x.about !== toast.about);
      return [...others.slice(-1), { ...toast, id }];
    });
  }, []);
  // An error stays: it often is the reason why the sheet opens again.
  const clear = useCallback(() => {
    cleared.current += 1;
    setToasts((ts) => ts.filter((x) => x.kind === "error"));
  }, []);
  const waitFor = useCallback((next: Wait) => {
    wait.current = next;
    return () => {
      if (wait.current === next) wait.current = null;
    };
  }, []);
  const value = useMemo<Toasts>(
    () => ({ push: (toast) => void push(toast), clear, home, waitFor }),
    [push, clear, home, waitFor],
  );
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div ref={findHome} />
      {home
        ? createPortal(
            <div
              ref={region}
              // the only live region: a second one inside it would say everything twice
              aria-live="polite"
              className="toasts pointer-events-none flex flex-col items-center gap-1 p-1 pt-[max(4px,env(safe-area-inset-top))] pb-[max(4px,env(safe-area-inset-bottom))]"
            >
              {toasts.map((x) => (
                <ToastBox key={x.id} toast={x} onDone={() => dismiss(x.id)} />
              ))}
            </div>,
            home.box,
          )
        : null}
    </ToastContext.Provider>
  );
}

/**
 * The place for messages in a sheet: put one into its content. The keyboard cannot
 * leave an open sheet, so while there is an outlet the messages stand in the last one.
 * Put it last: the first key of a sheet takes the focus when it opens.
 */
export function ToastOutlet() {
  const home = useContext(ToastContext)?.home;
  const enter = useCallback(
    (outlet: HTMLDivElement | null) => (outlet && home ? home.add(outlet) : undefined),
    [home],
  );
  return <div ref={enter} className="contents" />;
}

/**
 * For a picture that shows what a message says: the message waits until `wait` is
 * over, so that it does not lie over the movement. Errors never wait.
 */
export function useMessageWait(wait: Wait): void {
  const waitFor = useContext(ToastContext)?.waitFor;
  const onMessage = useEffectEvent(wait);
  useEffect(() => waitFor?.(() => onMessage()), [waitFor]);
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
      data-toast=""
      className="panel pointer-events-auto flex w-full max-w-[34rem] animate-rise flex-wrap items-center gap-2"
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
      <span className="min-w-0 flex-[1_1_7rem] font-bold">{toast.message}</span>
      {/* with large text the keys stand below, never on the words */}
      <div className="ml-auto flex items-center gap-2">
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
