"use client";

import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode, RefObject } from "react";

import { paintedSize } from "@/components/town/screen-header";
import { TownText } from "@/components/town/town-text";
import { Sign } from "@/components/ui/panel";
import type { DateString, LimitSettings } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { MONTH_WIDTH } from "@/lib/pixel/room";

import { MonthName } from "./month-sheets";
import { MOST_UNIFORMS } from "./room-scene";
import { ROOM_HEIGHT, ROOM_WIDTH, THINGS, type Thing } from "./things";

const dots = (n: number) => `calc(var(--u) * ${n})`;

/** In reading order: the wall from left to right, then the floor. */
const ORDER: Thing[] = [
  "light",
  "law",
  "permit",
  "jobs",
  "vacations",
  "timezone",
  "leave",
  "limits",
  "buffer",
  "movement",
  "name",
];

/** The things in the room as buttons, each with its sign. The drawing is behind them. */
export function Room({
  roomRef,
  limits,
  jobCount,
  month,
  onOpen,
}: {
  roomRef: RefObject<HTMLElement | null>;
  limits: LimitSettings | undefined;
  /** Jobs in use. The drawing has room for a few uniforms; a tag counts the rest. */
  jobCount: number;
  /** The month the wall calendar shows. */
  month: DateString;
  onOpen: (thing: Thing) => void;
}) {
  const t = useTranslations("Settings");
  return (
    <nav
      ref={roomRef}
      aria-label={t("roomLabel")}
      className="relative mx-auto shrink-0"
      style={{ width: dots(ROOM_WIDTH), height: dots(ROOM_HEIGHT) }}
    >
      {ORDER.map((thing) => (
        <ThingButton key={thing} thing={thing} onOpen={() => onOpen(thing)}>
          {thing === "law" && limits ? <LawPlate limits={limits} /> : null}
          {thing === "vacations" ? (
            <MonthName
              month={month}
              className="absolute"
              style={{ left: dots(1), top: dots(2), width: dots(MONTH_WIDTH) }}
            />
          ) : null}
          {thing === "jobs" && jobCount > MOST_UNIFORMS ? (
            <Sign tone="tag" className="absolute" style={{ ...signSize, right: 0, top: dots(-5) }}>
              {t("jobsTag", { count: jobCount - MOST_UNIFORMS })}
            </Sign>
          ) : null}
        </ThingButton>
      ))}
    </nav>
  );
}

/**
 * Signs follow the size of the reader's text only as far as there is wall
 * between them; the list of all settings says the same in any size.
 */
const signSize: CSSProperties = { fontSize: `min(var(--text-label), ${dots(5.4)})` };

/**
 * One thing to touch. The sign is part of it and lies above the areas of all
 * other things (no stacking context on the button, not even while it is pressed),
 * so a press on a sign always opens what the sign says.
 */
function ThingButton({
  thing,
  onOpen,
  children,
}: {
  thing: Thing;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const { x, y, w, h } = THINGS[thing];
  return (
    <button
      type="button"
      data-thing={thing}
      aria-haspopup="dialog"
      onClick={onOpen}
      style={{ left: dots(x), top: dots(y), width: dots(w), height: dots(h) }}
      className="group absolute min-h-[44px] min-w-[44px] cursor-pointer touch-manipulation"
    >
      <span
        className={`absolute z-10 flex w-0 group-active:translate-y-(--u) ${signSide(thing)}`}
        style={{ left: dots(THINGS[thing].sign.x - x), top: dots(THINGS[thing].sign.y - y) }}
      >
        <ThingSign thing={thing} />
      </span>{" "}
      {children}
    </button>
  );
}

/** The sign of a thing, the same wherever it hangs. */
export function ThingSign({ thing }: { thing: Thing }) {
  const t = useTranslations("Settings");
  return (
    <Sign tone="tag" data-sign={thing} className="shrink-0 whitespace-nowrap" style={signSize}>
      {t(`sign.${thing}`)}
    </Sign>
  );
}

/** Says beside the thing that what it shows is only being tried. */
export function NotSavedSign() {
  const t = useTranslations("Settings");
  return (
    <Sign tone="picked" className="shrink-0 whitespace-nowrap" style={signSize}>
      {t("notSaved")}
    </Sign>
  );
}

/** Signs at the edge of the picture grow inwards, however long the word is. */
export function signSide(thing: Thing): string {
  if (thing === "limits") return "justify-start";
  return thing === "name" ? "justify-end" : "justify-center";
}

/** The figures of the law on the enamel plate, from the API. */
function LawPlate({ limits }: { limits: LimitSettings }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  return (
    <span
      className="absolute flex flex-col items-center whitespace-nowrap text-action-ink"
      style={{ left: dots(3), top: dots(4), width: dots(36) }}
    >
      <TownText style={paintedSize}>{f.duration(limits.classWindowCapMinutes)}</TownText>{" "}
      <TownText style={{ ...paintedSize, marginTop: dots(-2) }}>{t("plateDays")}</TownText>
    </span>
  );
}
