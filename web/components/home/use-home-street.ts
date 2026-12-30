"use client";

import { useEffect, useEffectEvent, useRef, useSyncExternalStore, type RefObject } from "react";

import { useScene, type Scene } from "@/components/town/scene";
import { useDoor, useTown } from "@/components/town/town";
import { useMessageWait } from "@/components/ui/toast";
import { canMove, useMovement } from "@/lib/movement";
import type { BentoPlaces } from "@/lib/pixel/model";
import type { Grid, Point, Stage } from "@/lib/pixel/stage";

import { type HomeChange, type HomeFacts, HomePlay } from "./home-play";
import {
  bentoFor,
  drawHome,
  type HomeColors,
  type HomePlan,
  type PlaceName,
  type Street,
  streetFor,
} from "./home-scene";

/** The opening is played once for each time the page is loaded. */
let hasOpened = false;

/** Before the first measuring, and in tests without a layout: a phone. */
const FIRST_GUESS: Grid = { unit: 3, wide: false, width: 130, height: 281 };

export type HomeStreet = Scene & {
  street: Street;
  /** The words in the sky, the street, the lunch box and the text box in the HTML. */
  skyRef: RefObject<HTMLDivElement | null>;
  streetRef: RefObject<HTMLDivElement | null>;
  lunchRef: RefObject<HTMLButtonElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  /** The student walks to a thing that opens in front of the street. */
  visit: (name: PlaceName) => void;
  /** Into the telephone box, and `open` opens what is inside. */
  enterBooth: (open: () => void) => void;
  /** A finger is on the telephone box, or has slid away again. */
  approachBooth: (isNear: boolean) => void;
};

const onResize = (changed: () => void) => {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
};
const useWindowHeight = () =>
  useSyncExternalStore(
    onResize,
    () => window.innerHeight,
    () => 0,
  );

const placeOf = (href: string): PlaceName =>
  href.startsWith("/settings") ? "settings" : "calendar";
/** The thing that leads to the screen the student comes from. */
const placeFrom = (path: string): PlaceName | null =>
  path === "/settings" ? "settings" : path === "/calendar" ? "calendar" : null;

/**
 * Joins the picture of Home to its HTML: the text decides where the street, the
 * bench and the box are, and the API's answers decide what happens in them.
 */
export function useHomeStreet({
  facts,
  failed,
  counting,
  places,
  colors,
  change,
}: {
  /** Null while loading. */
  facts: HomeFacts | null;
  failed: boolean;
  /** The hours known so far may be out of date; new ones are on their way. */
  counting: boolean;
  places: BentoPlaces;
  colors: HomeColors;
  change: { kind: HomeChange; at: number } | null;
}): HomeStreet {
  const skyRef = useRef<HTMLDivElement>(null);
  const streetRef = useRef<HTMLDivElement>(null);
  const lunchRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const play = useRef<HomePlay | null>(null);
  const { moving } = useMovement();
  const windowHeight = useWindowHeight();

  const playOn = (stage: Stage): HomePlay => {
    if (play.current?.stage !== stage) play.current = new HomePlay(stage, !hasOpened);
    return play.current;
  };

  const planFor = ({ unit, wide, width, height }: Grid): HomePlan | null => {
    const street = streetRef.current;
    const lunch = lunchRef.current;
    const sky = skyRef.current;
    const panel = panelRef.current;
    if (!street || !lunch || !sky || !panel) return null;
    const dots = (cssPixels: number) => Math.round(cssPixels / unit);
    const heading = sky.querySelector("h1");
    const ground = streetFor({ unit, wide, width }, windowHeight);
    const top = dots(street.offsetTop) - ground.skyline;
    const free = dots(panel.offsetLeft + panel.offsetWidth);
    return {
      wide,
      width,
      height,
      street: ground,
      top,
      bento: bentoFor(places, { wide, width }),
      boxX: dots(lunch.offsetLeft),
      boxY: dots(lunch.offsetTop),
      signCovered: dots(sky.offsetTop + sky.offsetHeight) > top + 13,
      heading: heading
        ? {
            right: dots(heading.offsetLeft + heading.offsetWidth),
            end: dots(heading.offsetTop + heading.offsetHeight) - top,
          }
        : { right: 0, end: 0 },
      benchFree: wide && width - free > 60 ? free : null,
    };
  };

  const scene = useScene((frame, grid) => {
    const plan = planFor(grid);
    if (!plan) return;
    const now = playOn(frame.stage);
    now.setPlan(plan);
    now.tick(frame.time, frame.night);
    drawHome(frame, plan, now, colors);
  });
  const { stage, grid, boxRef } = scene;

  // The newest answers, and the change that led to them.
  const shownChange = useRef(change?.at ?? 0);
  const tell = useEffectEvent((on: Stage, news: HomeFacts) => {
    const isNew = change !== null && change.at > shownChange.current;
    if (isNew) shownChange.current = change.at;
    if (!hasOpened && canMove()) swingSigns(streetRef.current);
    playOn(on).show(news, isNew ? change.kind : null);
    hasOpened = true;
    if (on.still) on.redraw();
  });
  // The change can come before its hours or after them: the check tells it only once it is closed.
  useEffect(() => {
    if (stage && facts) tell(stage, facts);
  }, [stage, facts, change]);

  const wait = useEffectEvent((on: Stage) => {
    hasOpened = true;
    playOn(on).waitHere();
    if (on.still) on.redraw();
  });
  useEffect(() => {
    if (stage && failed) wait(stage);
  }, [stage, failed]);

  const cover = useEffectEvent((on: Stage) => {
    playOn(on).cover();
    if (on.still) on.redraw();
  });
  useEffect(() => {
    if (stage && counting) cover(stage);
  }, [stage, counting]);

  const finish = useEffectEvent((on: Stage) => {
    playOn(on).finish();
    on.redraw();
  });
  useEffect(() => {
    if (stage && !moving) finish(stage);
  }, [stage, moving]);

  // Without a loop, a late font or a longer text would leave the picture behind.
  useEffect(() => {
    const panel = panelRef.current;
    const sky = skyRef.current;
    if (!stage || moving || !panel || !sky) return;
    const observer = new ResizeObserver(() => stage.redraw());
    observer.observe(panel);
    observer.observe(sky);
    return () => observer.disconnect();
  }, [stage, moving]);

  /** A place in the picture, in CSS pixels of the window. */
  const inWindow = (at: Point | null | undefined) => {
    const box = boxRef.current?.getBoundingClientRect();
    return at && box && grid
      ? { x: box.left + at.x * grid.unit, y: box.top + at.y * grid.unit }
      : null;
  };
  /** Where the student is. */
  const spot = () => inWindow(play.current?.spot);
  useDoor(stage !== null, {
    leave: async (href) => {
      await play.current?.walkTo(placeOf(href));
      return spot();
    },
    arrive: (from) => {
      const name = placeFrom(from);
      if (name) void play.current?.comeFrom(name);
      return spot();
    },
  });

  // On phones a message lies over the feet of the street: first the rice is seen to move.
  useMessageWait(() =>
    moving && !failed && grid && !grid.wide ? (play.current?.whenMoved() ?? null) : null,
  );

  const { goInside } = useTown();
  return {
    ...scene,
    enterBooth: (open) =>
      goInside(() => {
        open();
        void play.current?.stayInBooth();
      }, inWindow(play.current?.boothSpot)),
    approachBooth: (isNear) => {
      if (isNear) void play.current?.approachBooth();
      else play.current?.leaveBooth();
    },
    street: streetFor(grid ?? FIRST_GUESS, windowHeight),
    skyRef,
    streetRef,
    lunchRef,
    panelRef,
    visit: (name) => void play.current?.visit(name),
  };
}

/** The signs swing one after the other when the hours are known. They never go away: they are keys. */
function swingSigns(street: HTMLElement | null): void {
  const at = (dots: number) => `translateY(calc(var(--u) * ${dots}))`;
  street?.querySelectorAll<HTMLElement>("[data-sign]").forEach((sign, i) => {
    const swing = sign.animate(
      [
        { transform: "none" },
        { transform: at(-4), offset: 0.3 },
        { transform: at(2), offset: 0.65 },
        { transform: at(-1), offset: 0.85 },
        { transform: "none" },
      ],
      { duration: 420, delay: 300 + i * 130, easing: "steps(9)" },
    );
    const end = () => swing.finish();
    window.addEventListener("pointerdown", end, { once: true, capture: true });
    swing.onfinish = () => window.removeEventListener("pointerdown", end, { capture: true });
  });
}
