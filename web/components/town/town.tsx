"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";

import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { expectSheet } from "@/components/ui/in-place";
import { applyMovement, canMove } from "@/lib/movement";
import { browserClock, fitCanvas, playIris, Timers, type Point } from "@/lib/pixel/stage";
import { afterLayers } from "@/lib/use-back-closes";

import { quickCircle } from "./quick-circle";

/*
 * Going from one place in the town to another: the student walks to the thing,
 * the picture closes to a circle, the next screen opens from a circle. The
 * links are real links; without movement they just go there, and so they do when
 * a key was pressed: who works with the keyboard does not wait for a walk.
 */

/** What a screen tells the town. Points are CSS pixels in the window. */
export type Door = {
  /** Walks the student to the way out; gives the point the circle closes on. */
  leave?: (href: string) => Promise<Point | null> | Point | null;
  /** The point the circle opens from. `from` is the path the student comes from. */
  arrive?: (from: string) => Point | null;
};

type Town = {
  go: (href: string) => void;
  /**
   * Into something that opens in front of the street and fills the window: a
   * quick circle closes on `at`, `open` puts the new thing there under it, and
   * the circle opens on its words. By keyboard and without movement it is there at once.
   */
  goInside: (open: () => void, at: Point | null) => void;
  openDoor: (door: Door) => () => void;
};

const TownContext = createContext<Town | null>(null);

/** The circle begins to close after this time, wherever the student is by then. */
const LONGEST_WALK_MS = 380;
/** A new screen has this long to draw itself before the circle opens anyway. */
const PATIENCE_MS = 500;
/** Longest time a picture may stay dark, whatever happens. */
const NEVER_DARK_MS = 2500;
const DOT = 3;
/** A sheet that has not come by then is not waited for. */
const SHEET_MS = 400;

/** The middle of what is read first in the sheet that has just opened. */
function wordsOfSheet(): Point | null {
  const words = document.querySelector("[data-sheet] section");
  if (!words) return null;
  const { left, top, width } = words.getBoundingClientRect();
  return { x: left + width / 2, y: top };
}

/** A new screen may need this long to load the heading that takes the focus. */
const HEADING_MS = 10_000;

/**
 * Puts the focus on the heading, now or as soon as there is one, and again when
 * a loading picture gives way to the real one. It stops when someone presses a
 * key or taps, or when the focus is somewhere else. Returns the way to call it off.
 */
export function focusHeading(): () => void {
  const lost = () => !document.activeElement || document.activeElement === document.body;
  const place = () => {
    const heading = document.querySelector<HTMLElement>("h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  };
  const observer = new MutationObserver(() => {
    if (lost()) place();
  });
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener("pointerdown", stop, true);
    window.removeEventListener("keydown", stop, true);
  };
  const timer = window.setTimeout(stop, HEADING_MS);
  window.addEventListener("pointerdown", stop, true);
  window.addEventListener("keydown", stop, true);
  observer.observe(document.body, { childList: true, subtree: true });
  place();
  return stop;
}

const pathOf = (href: string) => href.split(/[?#]/)[0]!.replace(/\/$/, "") || "/";

export function TownProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const veil = useRef<HTMLCanvasElement>(null);
  const door = useRef<Door | null>(null);
  const trip = useRef({ count: 0, dark: false, skipped: false, from: "" });
  const isByKey = useRef(false);
  const timers = useRef<Timers | null>(null);

  useEffect(() => {
    applyMovement();
    const mine = new Timers(browserClock());
    timers.current = mine;
    const skip = (e: Event) => {
      trip.current.skipped = true;
      isByKey.current = e.type === "keydown";
    };
    window.addEventListener("pointerdown", skip, true);
    window.addEventListener("keydown", skip, true);
    return () => {
      mine.close();
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("keydown", skip, true);
    };
  }, []);

  const wipe = useCallback(
    async (to: "open" | "closed", at: Point | null | undefined, play = playIris) => {
      const canvas = veil.current;
      if (!canvas || !timers.current) return;
      const { innerWidth, innerHeight } = window;
      const width = Math.ceil(innerWidth / DOT);
      const height = Math.ceil(innerHeight / DOT);
      const g = fitCanvas(canvas, width, height, DOT);
      if (!g) return;
      canvas.hidden = false;
      const centre = at ?? { x: innerWidth / 2, y: innerHeight / 2 };
      await play(g, {
        width,
        height,
        centre: { x: centre.x / DOT, y: centre.y / DOT },
        to,
        timers: timers.current,
        isSkipped: () => trip.current.skipped,
      });
    },
    [],
  );

  /** The window is free again, whatever circle was on its way. */
  const clear = useCallback(() => {
    trip.current.dark = false;
    if (veil.current) veil.current.hidden = true;
  }, []);

  const lift = useCallback(async () => {
    const t = trip.current;
    if (!t.dark) return;
    t.dark = false;
    const { count } = t;
    if (!t.skipped) await wipe("open", door.current?.arrive?.(t.from));
    if (count === t.count && veil.current) veil.current.hidden = true;
  }, [wipe]);

  const go = useCallback(
    async (href: string) => {
      const t = trip.current;
      const count = ++t.count;
      if (!canMove() || isByKey.current || pathOf(href) === pathOf(pathname)) {
        clear();
        afterLayers(() => router.push(href));
        return;
      }
      t.skipped = false;
      t.from = pathOf(pathname);
      const walked = Promise.resolve(door.current?.leave?.(href));
      const late = timers.current?.wait(LONGEST_WALK_MS).then(() => null);
      const at = await Promise.race([walked, late]);
      if (count !== t.count) return;
      await wipe("closed", at);
      if (count !== t.count) return;
      t.dark = true;
      afterLayers(() => router.push(href));
      timers.current?.after(NEVER_DARK_MS, () => void lift());
    },
    [pathname, router, wipe, lift, clear],
  );

  const goInside = useCallback(
    async (open: () => void, at: Point | null) => {
      const t = trip.current;
      const count = ++t.count;
      const isThere = expectSheet();
      if (!canMove() || isByKey.current) {
        clear();
        open();
        timers.current?.after(SHEET_MS, isThere);
        return;
      }
      t.skipped = false;
      await wipe("closed", at, quickCircle);
      if (count !== t.count) return isThere();
      open();
      const late = (timers.current?.now ?? 0) + SHEET_MS;
      while (!wordsOfSheet() && (timers.current?.now ?? Infinity) < late)
        if (!(await timers.current?.wait(10))) break;
      isThere();
      if (count !== t.count) return;
      if (!t.skipped) await wipe("open", wordsOfSheet(), quickCircle);
      if (count === t.count) clear();
    },
    [wipe, clear],
  );

  // A new screen: its heading takes the focus, so a screen reader reads it first.
  const arrived = useEffectEvent(() => {
    timers.current?.after(PATIENCE_MS, () => void lift());
  });
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    arrived();
    return focusHeading();
  }, [pathname]);

  const openDoor = useCallback(
    (d: Door) => {
      door.current = d;
      void lift();
      return () => {
        if (door.current === d) door.current = null;
      };
    },
    [lift],
  );

  const value = useMemo<Town>(
    () => ({
      go: (href) => void go(href),
      goInside: (open, at) => void goInside(open, at),
      openDoor,
    }),
    [go, goInside, openDoor],
  );
  return (
    <TownContext.Provider value={value}>
      {children}
      <canvas
        ref={veil}
        hidden
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-60"
      />
    </TownContext.Provider>
  );
}

export function useTown(): Pick<Town, "go" | "goInside"> {
  const town = useContext(TownContext);
  if (!town) throw new Error("useTown: missing <TownProvider>");
  return town;
}

/** Tells the town how to leave and enter this screen, once its picture is ready. */
export function useDoor(ready: boolean, door: Door): void {
  const town = useContext(TownContext);
  const leave = useEffectEvent((href: string) => door.leave?.(href) ?? null);
  const arrive = useEffectEvent((from: string) => door.arrive?.(from) ?? null);
  const openDoor = town?.openDoor;
  useEffect(() => {
    if (!ready || !openDoor) return;
    return openDoor({ leave: (href) => leave(href), arrive: (from) => arrive(from) });
  }, [ready, openDoor]);
}

/** A link to another place in the town. */
export function TownLink({
  href,
  ...rest
}: { href: string } & Omit<ComponentProps<typeof Link>, "href">) {
  const { go } = useTown();
  return (
    <Link
      href={href}
      onNavigate={(e) => {
        if (!canMove()) return;
        e.preventDefault();
        go(href);
      }}
      {...rest}
    />
  );
}
