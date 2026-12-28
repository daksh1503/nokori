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
import { applyMovement, canMove } from "@/lib/movement";
import { browserClock, fitCanvas, playIris, Timers, type Point } from "@/lib/pixel/stage";

/*
 * Going from one place in the town to another: the student walks to the thing,
 * the picture closes to a circle, the next screen opens from a circle. The
 * links are real links; without movement they just go there.
 */

/** What a screen tells the town. Points are CSS pixels in the window. */
export type Door = {
  /** Walks the student to the way out; gives the point the circle closes on. */
  leave?: (href: string) => Promise<Point | null> | Point | null;
  /** The point the circle opens from. */
  arrive?: () => Point | null;
};

type Town = {
  go: (href: string) => void;
  openDoor: (door: Door) => () => void;
};

const TownContext = createContext<Town | null>(null);

/** A new screen has this long to draw itself before the circle opens anyway. */
const PATIENCE_MS = 500;
/** Longest time a picture may stay dark, whatever happens. */
const NEVER_DARK_MS = 2500;
const DOT = 3;

const pathOf = (href: string) => href.split(/[?#]/)[0]!.replace(/\/$/, "") || "/";

export function TownProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const veil = useRef<HTMLCanvasElement>(null);
  const door = useRef<Door | null>(null);
  const trip = useRef({ count: 0, dark: false, skipped: false });
  const timers = useRef<Timers | null>(null);

  useEffect(() => {
    applyMovement();
    const mine = new Timers(browserClock());
    timers.current = mine;
    const skip = () => {
      trip.current.skipped = true;
    };
    window.addEventListener("pointerdown", skip, true);
    return () => {
      mine.close();
      window.removeEventListener("pointerdown", skip, true);
    };
  }, []);

  const wipe = useCallback(async (to: "open" | "closed", at: Point | null | undefined) => {
    const canvas = veil.current;
    if (!canvas || !timers.current) return;
    const { innerWidth, innerHeight } = window;
    const width = Math.ceil(innerWidth / DOT);
    const height = Math.ceil(innerHeight / DOT);
    const g = fitCanvas(canvas, width, height, DOT);
    if (!g) return;
    canvas.hidden = false;
    const centre = at ?? { x: innerWidth / 2, y: innerHeight / 2 };
    await playIris(g, {
      width,
      height,
      centre: { x: centre.x / DOT, y: centre.y / DOT },
      to,
      timers: timers.current,
      isSkipped: () => trip.current.skipped,
    });
  }, []);

  const lift = useCallback(async () => {
    const t = trip.current;
    if (!t.dark) return;
    t.dark = false;
    const { count } = t;
    if (!t.skipped) await wipe("open", door.current?.arrive?.());
    if (count === t.count && veil.current) veil.current.hidden = true;
  }, [wipe]);

  const go = useCallback(
    async (href: string) => {
      const t = trip.current;
      const count = ++t.count;
      if (!canMove() || pathOf(href) === pathOf(pathname)) {
        router.push(href);
        return;
      }
      t.skipped = false;
      const at = await door.current?.leave?.(href);
      if (count !== t.count) return;
      await wipe("closed", at);
      if (count !== t.count) return;
      t.dark = true;
      router.push(href);
      timers.current?.after(NEVER_DARK_MS, () => void lift());
    },
    [pathname, router, wipe, lift],
  );

  // A new screen: its heading takes the focus, so a screen reader reads it first.
  const arrived = useEffectEvent(() => {
    timers.current?.after(PATIENCE_MS, () => void lift());
  });
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    const heading = document.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    arrived();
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

  const value = useMemo<Town>(() => ({ go: (href) => void go(href), openDoor }), [go, openDoor]);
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

export function useTown(): Pick<Town, "go"> {
  const town = useContext(TownContext);
  if (!town) throw new Error("useTown: missing <TownProvider>");
  return town;
}

/** Tells the town how to leave and enter this screen, once its picture is ready. */
export function useDoor(ready: boolean, door: Door): void {
  const town = useContext(TownContext);
  const leave = useEffectEvent((href: string) => door.leave?.(href) ?? null);
  const arrive = useEffectEvent(() => door.arrive?.() ?? null);
  const openDoor = town?.openDoor;
  useEffect(() => {
    if (!ready || !openDoor) return;
    return openDoor({ leave: (href) => leave(href), arrive: () => arrive() });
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
