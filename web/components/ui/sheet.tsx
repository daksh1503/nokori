"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { land, landOnPage } from "@/lib/focus";

import { skyAt, skyGradient, rgb } from "@/lib/sky";
import { useTheme } from "@/lib/use-theme";

type SheetContextValue = {
  title: ReactNode;
  description?: ReactNode;
  panel: RefObject<HTMLDivElement | null>;
  overlay: RefObject<HTMLDivElement | null>;
  close: () => void;
};
const SheetContext = createContext<SheetContextValue | null>(null);

function useSheet() {
  const v = useContext(SheetContext);
  if (!v) throw new Error("useSheet: outside <Sheet>");
  return v;
}

/** Phones show a bottom sheet; from 640px it is a centred dialog. */
const isBottomSheet = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(max-width: 639px)").matches;

/**
 * Keeps a bottom sheet above the on-screen keyboard. The browser leaves
 * `fixed` boxes behind the keyboard, so the panel is lifted by what is
 * covered and capped to what is left.
 */
function useKeyboardInset(panel: RefObject<HTMLDivElement | null>, open: boolean) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) return;
    const fit = () => {
      const el = panel.current;
      if (!el) return;
      const covered = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const up = covered > 80 && isBottomSheet();
      el.style.bottom = up ? `${covered}px` : "";
      el.style.maxHeight = up ? `${Math.round(vv.height - 8)}px` : "";
    };
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
    };
  }, [open, panel]);
}

type Origin = { opener: Element | null; heading: Element | null };
/** Where each open panel was opened from, for a sheet that opens another. */
const origins = new WeakMap<Element, Origin>();

/**
 * Sends focus back to what opened the sheet once it has gone. Radix does this
 * only for its own trigger, and sheets here open from code: buttons, calendar
 * shifts, the N and C keys. If the opener has gone too (a deleted shift), the
 * heading of its section takes over, then the page's title.
 */
function useReturnFocus(panel: RefObject<HTMLDivElement | null>, open: boolean) {
  const origin = useRef<Origin>({ opener: null, heading: null });
  // Runs before the panel mounts and takes the focus.
  useLayoutEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const from = opener?.closest("[role=dialog]");
    const label = opener?.closest("section[aria-labelledby]")?.getAttribute("aria-labelledby");
    origin.current = (from && origins.get(from)) || {
      opener,
      heading: label ? document.getElementById(label) : null,
    };
  }, [open]);
  return {
    /** The dialog itself takes focus, not its close button; an autoFocus field inside still wins. */
    onOpenAutoFocus(e: Event) {
      e.preventDefault();
      if (!panel.current) return;
      origins.set(panel.current, origin.current);
      panel.current.focus();
    },
    onCloseAutoFocus(e: Event) {
      e.preventDefault();
      // Already somewhere useful: in the next sheet, or where the user went.
      const now = document.activeElement;
      if (now && now !== document.body) return;
      const { opener, heading } = origin.current;
      void (land(opener) || land(heading) || landOnPage());
    },
  };
}

/**
 * Callers clear their content as they close. This keeps what was shown until
 * the sheet has left, so it slides away whole instead of emptying first.
 */
const Kept = memo(
  function Kept({ children }: { open: boolean; children: ReactNode }) {
    return children;
  },
  (_, next) => !next.open,
);

/**
 * A modal sheet: slides up from the bottom on phones, a centred dialog on
 * larger screens. Radix handles focus trapping, Escape and aria wiring.
 *
 * By default it lays out a title, scrolling content and an optional footer.
 * With `bare`, the children compose <SheetHeader>, <SheetScroll> and
 * <SheetFooter> themselves (the shift sheets, with the sky on top).
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  bare = false,
  className = "",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  bare?: boolean;
  /** Extra classes for the panel, such as a fixed height. */
  className?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  useKeyboardInset(panel, open);
  const focus = useReturnFocus(panel, open);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          ref={overlay}
          className="sheet-overlay fixed inset-0 z-40 bg-[#040817]/60"
        />
        <Dialog.Content
          ref={panel}
          {...focus}
          className={`app sheet-panel fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-[28px] bg-card text-foreground shadow-card outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[calc(100dvh-32px)] sm:w-[min(600px,calc(100vw-32px))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] dark:ring-1 dark:ring-border ${className}`}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <Kept open={open}>
            <SheetContext.Provider
              value={{ title, description, panel, overlay, close: () => onOpenChange(false) }}
            >
              {bare ? (
                children
              ) : (
                <>
                  <SheetHeader />
                  <SheetScroll className="px-5 pt-3 pb-6 sm:px-7">{children}</SheetScroll>
                  {footer ? <SheetFooter>{footer}</SheetFooter> : null}
                </>
              )}
            </SheetContext.Provider>
          </Kept>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Dragged this far, or flicked this fast (px/ms), the sheet closes. */
const FAR = 120;
const FAST = 0.45;

/** Puts the panel `y` pixels below its place, with the backdrop fading along. */
function moveSheet(panel: HTMLElement | null, overlay: HTMLElement | null, y: number, ms: number) {
  if (!panel) return;
  panel.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.32, 0.72, 0, 1)` : "none";
  panel.style.transform = y ? `translateY(${y}px)` : "";
  if (overlay) {
    overlay.style.transition = ms ? `opacity ${ms}ms ease-out` : "none";
    overlay.style.opacity = y > 0 ? String(Math.max(0, 1 - y / panel.offsetHeight)) : "";
  }
}

/** Without an entrance or exit animation from here on. */
function still(...els: (HTMLElement | null)[]) {
  for (const el of els) if (el) el.style.animation = "none";
}

/**
 * Pulls a bottom sheet down by its header. The panel follows the finger with
 * a transform; letting go either settles it back or carries it out. Grabbing
 * it again mid-way picks it up from where it is.
 */
function useDragToClose() {
  const { panel, overlay, close } = useSheet();
  const drag = useRef<{ id: number; y0: number; base: number; y: number; t: number; v: number }>(
    null,
  );
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const place = (y: number, ms = 0) => moveSheet(panel.current, overlay.current, y, ms);

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      const el = panel.current;
      if (drag.current || !el || !isBottomSheet()) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if ((e.target as HTMLElement).closest("button, a, input, select, [data-no-drag]")) return;
      clearTimeout(timer.current);
      const now = getComputedStyle(el).transform;
      const base = now === "none" ? 0 : new DOMMatrixReadOnly(now).m42;
      // From here the finger is in charge, not the entrance animation.
      el.getAnimations().forEach((a) => a.finish());
      place(base);
      drag.current = { id: e.pointerId, y0: e.clientY, base, y: e.clientY, t: e.timeStamp, v: 0 };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dt = e.timeStamp - d.t;
      if (dt > 0) d.v = 0.6 * ((e.clientY - d.y) / dt) + 0.4 * d.v;
      d.y = e.clientY;
      d.t = e.timeStamp;
      const y = d.base + e.clientY - d.y0;
      // Upwards there is nowhere to go: it gives a little, then resists.
      place(y >= 0 ? y : -Math.min(14, Math.sqrt(-y) * 1.6));
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      const el = panel.current;
      if (!el) return;
      const y = d.base + e.clientY - d.y0;
      const flick = e.timeStamp - d.t < 80 ? d.v : 0;
      if (y > 0 && (flick > FAST || (y > FAR && flick > -0.1))) {
        const ms = Math.round(
          Math.min(220, Math.max(110, (el.offsetHeight - y) / Math.max(flick, 2))),
        );
        place(el.offsetHeight, ms);
        timer.current = setTimeout(() => {
          // Already gone from view: skip the closing animation.
          still(el, overlay.current);
          close();
        }, ms);
      } else place(0, 240);
    },
    onPointerCancel(e: PointerEvent<HTMLElement>) {
      if (drag.current?.id !== e.pointerId) return;
      drag.current = null;
      place(0, 240);
    },
  };
}

/**
 * The sheet's title and close button, and the handle that pulls it down on
 * phones. Given a `minute`, it sits on the sky at that time of day.
 */
export function SheetHeader({ minute }: { minute?: number }) {
  const t = useTranslations("Common");
  const { title, description } = useSheet();
  const drag = useDragToClose();
  const theme = useTheme();
  const sky = minute !== undefined;
  return (
    <div
      {...drag}
      className={`shrink-0 touch-none sm:touch-auto ${sky ? "text-deck-ink" : ""}`}
      style={sky ? { background: rgb(skyAt(minute, theme).top) } : undefined}
    >
      <div className="flex h-5 items-center justify-center sm:hidden" aria-hidden="true">
        <span className={`h-1.5 w-10 rounded-full ${sky ? "bg-white/40" : "bg-border"}`} />
      </div>
      <div className="flex items-start justify-between gap-4 px-5 pb-2 sm:px-7 sm:pt-6">
        <div className="min-w-0 pt-1.5">
          <Dialog.Title className="text-2xl leading-8 font-extrabold tracking-[-0.02em]">
            {title}
          </Dialog.Title>
          {description ? (
            <Dialog.Description
              className={`mt-0.5 text-sm ${sky ? "text-deck-muted" : "text-muted"}`}
            >
              {description}
            </Dialog.Description>
          ) : null}
        </div>
        <Dialog.Close
          className={`-mr-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ${
            sky
              ? "text-deck-muted hover:bg-white/10 hover:text-white focus-visible:outline-white!"
              : "text-muted hover:bg-surface hover:text-foreground"
          }`}
          aria-label={t("close")}
        >
          <X className="size-5" aria-hidden="true" />
        </Dialog.Close>
      </div>
    </div>
  );
}

/** The part that scrolls, between the header and the footer. */
export function SheetScroll({ className = "", ...rest }: ComponentProps<"div">) {
  return (
    <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${className}`} {...rest} />
  );
}

/**
 * The top of a sheet's content, carrying on the header's sky at `minute`.
 * White ink; the sheet's own surface starts below it.
 */
export function SheetSky({ minute, children }: { minute: number; children: ReactNode }) {
  const theme = useTheme();
  return (
    <div
      className="overflow-x-clip px-5 pt-2 pb-4 text-deck-ink forced-color-adjust-none sm:px-7 sm:pb-5"
      style={{ background: skyGradient(minute, theme) }}
    >
      {children}
    </div>
  );
}

/** Actions that stay in reach while the content scrolls. */
export function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[72px] shrink-0 items-center justify-end gap-2 border-t border-border bg-card px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-7">
      {children}
    </div>
  );
}
