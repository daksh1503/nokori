"use client";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import { useToday, useUser } from "@/components/app-shell";
import { PixelIcon } from "@/components/pixel-icon";
import { Box } from "@/components/settings/boxes";
import { Room } from "@/components/settings/room";
import { RoomProvider, type RoomView } from "@/components/settings/room-box";
import { roomFacts, type Tried } from "@/components/settings/room-facts";
import {
  AT_DOOR,
  DOOR_POINT,
  POKE_MS,
  SEAT,
  drawRoom,
  turnClock,
  type Poke,
  type WallClock,
} from "@/components/settings/room-scene";
import { SettingList, type RoomData } from "@/components/settings/setting-list";
import { Spotlight } from "@/components/settings/spotlight";
import { extentOf, sideOf, type Thing } from "@/components/settings/things";
import { useAnchor } from "@/components/settings/use-anchor";
import { freeAbove, useRoomInView } from "@/components/settings/use-room-in-view";
import { minuteIn } from "@/components/settings/wall-clock";
import { SceneBox, useScene } from "@/components/town/scene";
import { ScreenHeader } from "@/components/town/screen-header";
import { useDoor } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import { ErrorState } from "@/components/ui/states";
import { Hero, measureGrid } from "@/lib/pixel/stage";
import { useQuery } from "@/lib/query";
import { closeTopLayer, useBackCloses } from "@/lib/use-back-closes";

const LEAVE_MS = 260;
const ARRIVE_MS = 600;

/** What is open, and where it was asked for: there the focus goes back. */
type Open = { thing: Thing; from: "room" | "list" };

/**
 * The student's room (SPEC §12.13). Every setting is a thing in it. Its box opens
 * beside it, and the thing shows a change while it is made. All settings also stand
 * in a list with what is set now: under the room on phones, behind a key in a wide room.
 */
export function SettingsPage() {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const user = useUser();
  const today = useToday();
  const data: RoomData = {
    jobs: useQuery("jobs", (a) => a.listJobs()),
    vacations: useQuery("vacations", (a) => a.listVacations()),
    limits: useQuery("limits", (a) => a.getLimits()),
  };
  const failed = Object.values(data).filter((q) => q.error);
  const [open, setOpen] = useState<Open | null>(null);
  const [tried, setTried] = useState<Tried | null>(null);
  /** Of the box that is open. */
  const [boxHeight, setBoxHeight] = useState<number | null>(null);
  const [isListOpen, setListOpen] = useState(false);
  const facts = roomFacts(
    {
      jobs: data.jobs.data,
      vacations: data.vacations.data,
      limits: data.limits.data,
      hasPermit: user.permitStatus === "comprehensive",
      today,
    },
    tried,
  );
  const timezone = tried?.timezone ?? user.timezone;

  const page = useRef<HTMLDivElement>(null);
  const roomRef = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  const listKey = useRef<HTMLButtonElement>(null);
  const hero = useRef<Hero | null>(null);
  const poke = useRef<Poke>(null);
  const clock = useRef<WallClock | null>(null);
  /** The same as `open`, for what happens after the box is gone. */
  const isOpen = useRef(false);

  const scene = useScene((frame, grid) => {
    hero.current ??= seated(new Hero(frame.stage, SEAT));
    clock.current = turnClock(clock.current, minuteIn(timezone, new Date()), frame.now);
    drawRoom(frame, {
      ...facts,
      width: grid.width,
      height: grid.height,
      left: leftOf(roomRef.current, grid.unit),
      clock: clock.current,
      poke: poke.current,
      hero: hero.current,
    });
  });
  const { stage, grid } = scene;
  const unit = grid?.unit ?? null;

  const touch = (thing: Thing) => {
    if (!stage) return;
    poke.current = { thing, at: stage.now };
    stage.stir(POKE_MS);
  };
  const show = (thing: Thing, from: Open["from"] = "room") => {
    if (thing === open?.thing) return;
    isOpen.current = true;
    setOpen({ thing, from });
  };
  const close = () => {
    isOpen.current = false;
    setOpen(null);
    setBoxHeight(null);
  };
  useAnchor((thing) => show(thing));
  useRoomInView({ room: roomRef, open: open?.thing ?? null, unit, boxHeight });

  // The thing stirs when it is opened, and whenever it shows something else.
  const picture = JSON.stringify([facts, timezone]);
  const stir = useEffectEvent((thing: Thing) => touch(thing));
  useEffect(() => {
    if (open) stir(open.thing);
  }, [open, picture]);

  const view: RoomView = {
    unit,
    side: open?.from === "list" && isListOpen ? "right" : open ? sideOf(open.thing) : "right",
    level: open && grid ? levelOf(open.thing, grid.height) : 0.5,
    free: open ? freeAbove(open.thing) : "20dvh",
    thingAt: (x, y) => {
      const other = thingAt(roomRef.current, x, y);
      return other === open?.thing ? null : other;
    },
    goTo: (thing) => show(thing),
    onHeight: setBoxHeight,
    onGone: () => {
      if (isOpen.current || !open) return;
      const from = open.from === "list" ? list.current : roomRef.current;
      from
        ?.querySelector<HTMLElement>(`[data-thing="${open.thing}"]`)
        ?.focus({ preventScroll: true });
    },
    tryOn: setTried,
  };

  const closeList = () => {
    setListOpen(false);
    listKey.current?.focus();
  };
  useBackCloses(isListOpen, closeList);
  useEffect(() => {
    if (isListOpen) list.current?.focus({ preventScroll: true });
  }, [isListOpen]);

  const doorPoint = () => {
    const room = roomRef.current?.getBoundingClientRect();
    if (!room || !grid) return null;
    const point = { x: room.x + DOOR_POINT.x * grid.unit, y: room.y + DOOR_POINT.y * grid.unit };
    return point.y > 0 ? point : null;
  };
  useDoor(!!stage, {
    leave: async () => {
      const at = doorPoint();
      if (at) await hero.current?.walk(AT_DOOR, { maxMs: LEAVE_MS, dotsASecond: 200 });
      return at;
    },
    arrive: () => {
      const student = hero.current;
      if (student && stage && !stage.still) {
        student.x = AT_DOOR;
        void student.walk(SEAT, { maxMs: ARRIVE_MS }).then((there) => there && seated(student));
      }
      return doorPoint();
    },
  });

  // The list and the light on a thing are beside the scene, not in it, and measure their
  // places in the same dots. Known before the first picture, so that nothing jumps.
  useLayoutEffect(() => {
    const size = unit ?? firstUnit(page.current);
    if (size) page.current?.style.setProperty("--u", `${size}px`);
  }, [unit]);
  return (
    <div
      ref={page}
      className="relative flex flex-1 flex-col bg-paper"
      onKeyDown={(e) => {
        const isHere = e.currentTarget.contains(e.target as Node);
        if (e.key === "Escape" && isListOpen && isHere) closeTopLayer();
      }}
    >
      <SceneBox
        boxRef={scene.boxRef}
        canvasRef={scene.canvasRef}
        className="shrink-0 min-[1000px]:flex-1"
      >
        <div className="absolute inset-x-0 top-0 z-20">
          <ScreenHeader title={t("title")} isPainted>
            <Button
              ref={listKey}
              variant="secondary"
              className="max-[999px]:hidden"
              aria-expanded={isListOpen}
              aria-controls="all-settings"
              onClick={() => (isListOpen ? closeList() : setListOpen(true))}
            >
              <PixelIcon name={isListOpen ? "close" : "down"} />
              {t("listLabel")}
            </Button>
          </ScreenHeader>
        </div>
        <Room
          roomRef={roomRef}
          limits={data.limits.data}
          jobCount={facts.jobs.length}
          month={facts.month}
          onOpen={show}
        />
        <div className="absolute bottom-2 left-2 flex max-w-[24rem] flex-col gap-2 max-[999px]:hidden">
          {/* On phones the list right below says it. */}
          {failed.length ? (
            <ErrorState
              error={failed[0]!.error}
              onRetry={() => failed.forEach((q) => q.refetch())}
            />
          ) : null}
          <Plate className="text-tight">{tc("disclaimer")}</Plate>
        </div>
      </SceneBox>
      <section
        ref={list}
        id="all-settings"
        tabIndex={-1}
        aria-label={t("listLabel")}
        className={`panel mx-auto max-w-[34rem] min-[1000px]:absolute min-[1000px]:top-18 min-[1000px]:right-2 min-[1000px]:left-[calc(50%+var(--u)*67)] min-[1000px]:z-20 min-[1000px]:mr-0 min-[1000px]:ml-auto min-[1000px]:max-h-[calc(100%-5rem)] min-[1000px]:flex-col ${
          isListOpen ? "min-[1000px]:flex" : "min-[1000px]:hidden"
        } ${open ? "min-[1000px]:invisible" : ""}`}
      >
        <div className="flex flex-col gap-3 min-[1000px]:-mx-2 min-[1000px]:min-h-0 min-[1000px]:overflow-y-auto min-[1000px]:overscroll-contain min-[1000px]:px-2 min-[1000px]:py-2">
          <SettingList data={data} onOpen={(thing) => show(thing, "list")} />
        </div>
      </section>
      <Plate className="mx-auto max-w-[34rem] text-tight min-[1000px]:hidden">
        {tc("disclaimer")}
      </Plate>
      {open ? (
        <>
          <Spotlight thing={open.thing} unsaved={tried !== null && !tried.isSaved} />
          <RoomProvider value={view}>
            <Box thing={open.thing} limits={data.limits} onClose={close} />
          </RoomProvider>
        </>
      ) : null}
    </div>
  );
}

/** The size of a dot the scene is going to have. Null where nothing has a size, as in tests. */
function firstUnit(page: HTMLElement | null): number | null {
  if (!page?.clientWidth) return null;
  return measureGrid(page.clientWidth, window.innerHeight, "scene", window.devicePixelRatio).unit;
}

/** How far down in a room of this height the middle of the thing is, 0 to 1. */
function levelOf(thing: Thing, height: number): number {
  const { top, bottom } = extentOf(thing);
  return Math.min(1, (top + bottom) / 2 / height);
}

/** The thing, or its sign, at a point of the window. The signs lie above all things. */
function thingAt(room: HTMLElement | null, x: number, y: number): Thing | null {
  const isAt = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.left <= x && x < r.right && r.top <= y && y < r.bottom;
  };
  const sign = [...(room?.querySelectorAll<HTMLElement>("[data-sign]") ?? [])].find(isAt);
  if (sign) return sign.dataset.sign as Thing;
  const things = [...(room?.querySelectorAll<HTMLElement>("[data-thing]") ?? [])].filter(isAt);
  return (things.at(-1)?.dataset.thing as Thing | undefined) ?? null;
}

function seated(hero: Hero): Hero {
  hero.act = "sit";
  hero.x = SEAT;
  return hero;
}

/** The left edge of the room's drawing, in dots of the scene. */
const leftOf = (room: HTMLElement | null, unit: number): number =>
  Math.round((room?.offsetLeft ?? 0) / unit);
