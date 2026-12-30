"use client";

import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";

import { useUser } from "@/components/app-shell";
import { Box } from "@/components/settings/boxes";
import { Room } from "@/components/settings/room";
import {
  AT_DOOR,
  DOOR_POINT,
  POKE_MS,
  SEAT,
  drawRoom,
  type Poke,
  type Thing,
} from "@/components/settings/room-scene";
import { SettingList, type RoomData } from "@/components/settings/setting-list";
import { clearAnchor, useAnchor } from "@/components/settings/use-anchor";
import { minuteIn } from "@/components/settings/wall-clock";
import { SceneBox, useScene } from "@/components/town/scene";
import { ScreenHeader } from "@/components/town/screen-header";
import { useDoor } from "@/components/town/town";
import { Panel, Plate } from "@/components/ui/panel";
import { Hero, measureGrid } from "@/lib/pixel/stage";
import { useQuery } from "@/lib/query";

const LEAVE_MS = 260;
const ARRIVE_MS = 600;

/** The sheet gives the focus back within this time. */
const SHEET_GONE_MS = 60;

/**
 * The student's room (SPEC §12.13). Every setting is a thing in it, and stands in
 * the list beside it with what is set now; both open the same text box.
 */
export function SettingsPage() {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const user = useUser();
  const data: RoomData = {
    jobs: useQuery("jobs", (a) => a.listJobs()),
    vacations: useQuery("vacations", (a) => a.listVacations()),
    limits: useQuery("limits", (a) => a.getLimits()),
  };
  const activeJobs = (data.jobs.data ?? []).filter((j) => !j.archived);
  const [open, setOpen] = useState<Thing | null>(null);
  const roomRef = useRef<HTMLElement>(null);
  const hero = useRef<Hero | null>(null);
  const poke = useRef<Poke>(null);

  const scene = useScene((frame, grid) => {
    hero.current ??= seated(new Hero(frame.stage, SEAT));
    drawRoom(frame, {
      width: grid.width,
      height: grid.height,
      left: leftOf(roomRef.current, grid.unit),
      poke: poke.current,
      hero: hero.current,
      jobs: activeJobs.map((j) => ({
        color: j.color,
        letter: j.name.trim().charAt(0).toUpperCase(),
      })),
      permit: user.permitStatus === "comprehensive",
      vacation: !!data.vacations.data?.length,
      bufferMinutes: data.limits.data?.safetyBufferMinutes ?? null,
      minuteOfDay: minuteIn(user.timezone, new Date()),
    });
  });
  const { stage, grid } = scene;

  const touch = (thing: Thing) => {
    if (!stage) return;
    poke.current = { thing, at: stage.now };
    stage.stir(POKE_MS);
  };
  const show = (thing: Thing) => {
    if (thing === open) return;
    touch(thing);
    // Opened by a link, or in Safari, where a click does not focus: come back to the thing.
    focusIfLost(roomRef.current, thing);
    setOpen(thing);
  };
  const close = () => {
    if (open) {
      touch(open);
      // The box that was loading gave way to the full one, which does not know where it came from.
      window.setTimeout(() => focusIfLost(roomRef.current, open), SHEET_GONE_MS);
    }
    clearAnchor();
    setOpen(null);
  };
  useAnchor(show);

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

  // The list is beside the scene, not in it, and measures its place in the same dots.
  // Known before the first picture, so that nothing jumps when the scene is measured.
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const unit = grid?.unit ?? firstUnit(page.current);
    if (unit) page.current?.style.setProperty("--u", `${unit}px`);
  }, [grid]);
  return (
    <div
      ref={page}
      className="bg-paper min-[720px]:grid min-[720px]:grid-cols-[minmax(max(calc(var(--u)*132),19rem),1fr)_minmax(0,34rem)] min-[720px]:items-start"
    >
      {/* On wide screens the room stays in view while the list goes by. */}
      <SceneBox
        boxRef={scene.boxRef}
        canvasRef={scene.canvasRef}
        className="min-[720px]:sticky min-[720px]:top-0 min-[720px]:col-span-full min-[720px]:row-start-1 min-[720px]:grid min-[720px]:h-svh min-[720px]:min-h-[calc(var(--u)*228)] min-[720px]:grid-cols-subgrid"
      >
        <div className="absolute inset-x-0 top-0 z-20">
          <ScreenHeader title={t("title")} />
        </div>
        <Room
          roomRef={roomRef}
          limits={data.limits.data}
          jobCount={activeJobs.length}
          onOpen={show}
        />
      </SceneBox>
      <div className="relative flex flex-col gap-2 pb-[max(1rem,env(safe-area-inset-bottom))] min-[720px]:col-start-2 min-[720px]:row-start-1 min-[720px]:py-2 min-[720px]:pr-2">
        <Panel aria-label={t("listLabel")} className="flex flex-col gap-3">
          <SettingList data={data} onOpen={show} />
        </Panel>
        <Plate className="mx-1 text-tight min-[720px]:mx-0">{tc("disclaimer")}</Plate>
      </div>
      {open ? <Box thing={open} limits={data.limits} onClose={close} /> : null}
    </div>
  );
}

/** The size of a dot the scene is going to have. Null where nothing has a size, as in tests. */
function firstUnit(page: HTMLElement | null): number | null {
  if (!page?.clientWidth) return null;
  return measureGrid(page.clientWidth, window.innerHeight, "scene", window.devicePixelRatio).unit;
}

function focusIfLost(room: HTMLElement | null, thing: Thing): void {
  if (document.activeElement !== document.body) return;
  room?.querySelector<HTMLElement>(`[data-thing="${thing}"]`)?.focus({ preventScroll: true });
}

function seated(hero: Hero): Hero {
  hero.act = "sit";
  hero.x = SEAT;
  return hero;
}

/** The left edge of the room's drawing, in dots of the scene. */
const leftOf = (room: HTMLElement | null, unit: number): number =>
  Math.round((room?.offsetLeft ?? 0) / unit);
