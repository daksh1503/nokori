"use client";

import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode, RefObject } from "react";

import { Sign } from "@/components/ui/panel";
import { TownText } from "@/components/town/town-text";
import type { LimitSettings } from "@/lib/api";
import { useFormat } from "@/lib/format";

import { MOST_UNIFORMS, ROOM_HEIGHT, ROOM_WIDTH, THINGS, type Thing } from "./room-scene";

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
  onOpen,
}: {
  roomRef: RefObject<HTMLElement | null>;
  limits: LimitSettings | undefined;
  /** Jobs in use. The drawing has room for a few uniforms; a tag counts the rest. */
  jobCount: number;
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
 * between them; the list below says the same in any size.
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
  const t = useTranslations("Settings");
  const { x, y, w, h, sign } = THINGS[thing];
  const place: CSSProperties = { left: dots(x), top: dots(y), width: dots(w), height: dots(h) };
  const signPlace: CSSProperties = { left: dots(sign.x - x), top: dots(sign.y - y) };
  return (
    <button
      type="button"
      data-thing={thing}
      aria-haspopup="dialog"
      onClick={onOpen}
      style={place}
      className="group absolute min-h-[44px] min-w-[44px] cursor-pointer touch-manipulation"
    >
      <span
        className={`absolute z-10 flex w-0 group-active:translate-y-(--u) ${signSide(thing)}`}
        style={signPlace}
      >
        <Sign tone="tag" className="shrink-0 whitespace-nowrap" style={signSize}>
          {t(`sign.${thing}`)}
        </Sign>
      </span>{" "}
      {children}
    </button>
  );
}

/** Signs at the edge of the picture grow inwards, however long the word is. */
function signSide(thing: Thing): string {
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
      <TownText>{f.duration(limits.classWindowCapMinutes)}</TownText>{" "}
      <TownText style={{ marginTop: dots(-2) }}>{t("plateDays")}</TownText>
    </span>
  );
}
