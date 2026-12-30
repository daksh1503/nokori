"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { TownText } from "@/components/town/town-text";
import { ToastOutlet, useClearToasts } from "@/components/ui/toast";
import { inPlace, useSheetEnds } from "@/components/ui/in-place";
import { useLeaveQuestion } from "@/components/ui/use-leave-question";
import { closeTopLayer, useBackCloses } from "@/lib/use-back-closes";

import type { Tried } from "./room-facts";
import type { Thing } from "./things";

/** What the room tells the box that is open in it. */
export type RoomView = {
  /** CSS pixels to a dot, so that the frame of the box has the dots of the room. */
  unit: number | null;
  /** Wide rooms: the side the box stands on. */
  side: "left" | "right";
  /** Wide rooms: how far down the thing is, 0 to 1. The box stands level with it. */
  level: number;
  /** Phones: so much of the window stays free above the box, for the thing. */
  free: string;
  /** The thing at a point of the window. */
  thingAt: (x: number, y: number) => Thing | null;
  goTo: (thing: Thing) => void;
  /** How high the box is now, in CSS pixels: on phones the room makes way for it. */
  onHeight: (height: number) => void;
  /** The box is gone: the focus goes back to where it came from. */
  onGone: () => void;
  tryOn: (tried: Tried | null) => void;
};

const RoomContext = createContext<RoomView | null>(null);
export const RoomProvider = RoomContext.Provider;

/**
 * Shows something in the room while it is being tried; null shows what is saved.
 * Without a room around it, as in the first steps, nothing happens.
 */
export function useTryOn(tried: Tried | null): void {
  const tryOn = useContext(RoomContext)?.tryOn;
  const key = JSON.stringify(tried);
  useEffect(() => {
    if (!tryOn) return;
    tryOn(JSON.parse(key) as Tried | null);
    return () => tryOn(null);
  }, [tryOn, key]);
}

/**
 * The text box of one setting. It stands at the foot of the window on phones and
 * beside the thing in a wide room, never over it: the thing shows what is being
 * changed. It is there only while it is open. The rest is as in every sheet:
 * Radix keeps the focus inside, and Escape, Back and a tap beside it close what
 * lies on top; with something `unsaved` it asks first. A tap on another thing
 * goes there.
 */
export function SettingBox({
  title,
  isTyped = false,
  description,
  unsaved = false,
  onClose,
  children,
}: {
  title: string;
  /** The title is something the student wrote: never in the letters of the town. */
  isTyped?: boolean;
  description?: ReactNode;
  unsaved?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("Common");
  const room = useContext(RoomContext);
  const clearToasts = useClearToasts();
  const { leave, question } = useLeaveQuestion(unsaved, onClose);
  useBackCloses(true, leave);
  useSheetEnds(true);

  const box = useRef<HTMLDivElement>(null);
  const arrive = useCallback((el: HTMLDivElement | null) => {
    box.current = el;
    inPlace(el);
  }, []);
  const onHeight = room?.onHeight;
  useEffect(() => {
    const el = box.current;
    if (!el || !onHeight || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => onHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [onHeight]);

  const place = {
    ...(room?.unit ? { "--u": `${room.unit}px` } : {}),
    "--free": room?.free ?? "20dvh",
    gridTemplateRows: `minmax(0, ${room?.level ?? 0.5}fr) minmax(0, auto) minmax(0, ${1 - (room?.level ?? 0.5)}fr)`,
  } as CSSProperties;
  return (
    <Dialog.Root open onOpenChange={(open) => !open && leave()}>
      <Dialog.Portal>
        {/* The room itself grows dim (Spotlight); this only catches taps. */}
        <Dialog.Overlay className="fixed inset-0 z-40" />
        <div
          style={place}
          className={`pointer-events-none fixed inset-0 z-50 flex items-end justify-center min-[1000px]:top-18 min-[1000px]:bottom-2 min-[1000px]:grid min-[1000px]:grid-cols-[minmax(0,34rem)] min-[1000px]:items-stretch ${
            room?.side === "left"
              ? "min-[1000px]:right-[calc(50%+var(--u)*67)] min-[1000px]:left-2 min-[1000px]:justify-end"
              : "min-[1000px]:right-2 min-[1000px]:left-[calc(50%+var(--u)*67)] min-[1000px]:justify-start"
          }`}
        >
          <Dialog.Content
            ref={arrive}
            data-sheet=""
            className="panel pointer-events-auto relative flex max-h-[calc(100dvh-var(--free))] w-full max-w-[34rem] animate-rise flex-col gap-2 outline-none min-[1000px]:row-start-2 min-[1000px]:max-h-full min-[1000px]:animate-appear"
            onOpenAutoFocus={() => clearToasts?.()}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              room?.onGone();
            }}
            onEscapeKeyDown={(e) => {
              e.preventDefault();
              closeTopLayer();
            }}
            onPointerDownOutside={(e) => {
              const { clientX, clientY } = e.detail.originalEvent;
              const other = unsaved ? null : room?.thingAt(clientX, clientY);
              if (!other) return;
              e.preventDefault();
              // After the press itself, which would take the focus out of the new box.
              window.setTimeout(() => room?.goTo(other));
            }}
            {...(description ? {} : { "aria-describedby": undefined })}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 pt-2">
                <Dialog.Title className="text-lead font-bold wrap-anywhere">
                  {isTyped ? title : <TownText>{title}</TownText>}
                </Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-1 text-tight text-soft">
                    {description}
                  </Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close className="btn size-12 shrink-0 !p-0 !pb-1" aria-label={t("close")}>
                <PixelIcon name="close" />
              </Dialog.Close>
            </div>
            {/* the margin leaves room for the focus ring at the edges */}
            <div className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
              <div className="flex flex-col gap-4">{children}</div>
            </div>
            {question}
            <ToastOutlet />
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
