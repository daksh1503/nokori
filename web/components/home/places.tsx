"use client";

import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode, Ref } from "react";

import { useSheets } from "@/components/sheets";
import { TownLink } from "@/components/town/town";
import { buttonClass } from "@/components/ui/button";
import { Sign } from "@/components/ui/panel";
import type { Grid } from "@/lib/pixel/stage";

import type { Place, PlaceName, Street } from "./home-scene";

const dots = (n: number) => `calc(var(--u) * ${n})`;
/** Narrower than this (a phone at 200% zoom) the signs do not fit into the picture. */
const TINY_WIDTH = 300;
/** On small dots the telephone's sign hangs this much lower, so that the room above it stays free. */
const KEY_DROP = 9;

/** Stands on the thing's own ground, as wide as its sign, and grows upwards. */
function thingStyle({ skyline, bench, camera }: Street, p: Place): CSSProperties {
  const middle = dots(p.x - camera + p.width / 2);
  return {
    left: middle,
    bottom: dots(bench - p.y - p.height),
    minWidth: `max(44px, ${dots(p.width)})`,
    // never above the words in the sky
    maxHeight: dots(p.y + p.height - skyline + 40),
    // in the middle of the thing, but one dot inside the screen on both sides
    transform: `translateX(max(var(--u) - ${middle}, min(-50%, 100cqw - var(--u) - ${middle} - 100%)))`,
  };
}

const thingClass =
  "group absolute flex w-max cursor-pointer touch-manipulation flex-col items-center text-tight";

/**
 * The things in the street that lead somewhere. The drawing is behind them on
 * the canvas; here are their signs, and room to tap on the whole thing. On the
 * narrowest screens the signs stand in a row under the picture.
 */
export function Places({
  streetRef,
  street,
  grid,
  isMain,
  onVisit,
}: {
  /** The room the picture of the street takes. */
  streetRef: Ref<HTMLDivElement>;
  street: Street;
  grid: Grid | null;
  /** The telephone is the main action of the screen. */
  isMain: boolean;
  onVisit: (name: PlaceName) => void;
}) {
  const t = useTranslations("Home");
  const sheets = useSheets();
  const isTiny = grid !== null && grid.width * grid.unit < TINY_WIDTH;
  const { settings, check, shifts, calendar } = street.places;
  const isUpstairs = settings.floor !== undefined;
  const keyDrop = grid !== null && !grid.wide && grid.unit < 3 ? KEY_DROP : 0;

  /** The place of a thing in the picture; in the row under it a plain button. */
  const thing = (p: Place) =>
    isTiny
      ? { className: "group flex min-h-11 items-center text-tight" }
      : { className: thingClass, style: thingStyle(street, p) };
  const room = (height: number) =>
    isTiny ? null : <span aria-hidden="true" style={{ height: dots(height) }} />;

  const things = (
    <>
      <TownLink
        href="/settings"
        aria-label={t("roomName")}
        {...(isUpstairs && !isTiny
          ? {
              // on phones the door is upstairs: the sign hangs beside it
              className: "group absolute flex min-h-11 items-start text-tight",
              style: {
                left: dots(settings.x),
                top: dots(settings.y - street.skyline),
                height: dots(settings.height),
                paddingLeft: dots(19),
                paddingTop: dots(keyDrop ? 0 : 4),
              },
            }
          : thing(settings))}
      >
        <ThingSign>{t("room")}</ThingSign>
        {isUpstairs ? null : room(settings.height)}
      </TownLink>
      <button
        type="button"
        {...thing(check)}
        onClick={() => {
          onVisit("check");
          sheets.openCheck();
        }}
      >
        <span
          data-sign
          className={buttonClass(
            isMain ? "primary" : "secondary",
            "md",
            isTiny ? "" : "max-w-[6.6rem] px-1! text-balance",
          )}
        >
          {t("check")}
        </span>
        {room(check.height - keyDrop)}
      </button>
      <button
        type="button"
        {...thing(shifts)}
        onClick={() => {
          onVisit("shifts");
          sheets.openBoard();
        }}
      >
        <ThingSign>{t("shifts")}</ThingSign>
        {room(shifts.height)}
      </button>
      <TownLink href="/calendar" {...thing(calendar)}>
        <ThingSign>{t("calendar")}</ThingSign>
        {room(calendar.height)}
      </TownLink>
    </>
  );

  return (
    <nav aria-label={t("places")} className="shrink-0">
      <div
        ref={streetRef}
        // a message covers the feet of the street, not the answer above it or the signs
        data-toasts-low=""
        className="@container relative"
        style={{ height: dots(street.bench - street.skyline) }}
      >
        {isTiny ? null : things}
      </div>
      {isTiny ? (
        <div className="flex flex-wrap items-center gap-1 px-1 pt-[calc(var(--u)*5)]">{things}</div>
      ) : null}
    </nav>
  );
}

function ThingSign({ children }: { children: ReactNode }) {
  return (
    <Sign data-sign className="group-hover:brightness-110 group-active:translate-y-(--u)">
      {children}
    </Sign>
  );
}
