"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { useRef, type ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { focusBack } from "@/lib/focus-back";
import { closeTopLayer, useBackCloses } from "@/lib/use-back-closes";

import { inPlace, useSheetEnds } from "./in-place";
import { ToastOutlet, useClearToasts } from "./toast";
import { useLeaveQuestion } from "./use-leave-question";

/**
 * The text box as a dialog: it rises from the bottom on phones and stands in
 * the middle on wider screens, with the town dimmed behind it. `scene` puts a
 * drawing above the text box and fills the screen on phones. Radix keeps the
 * focus inside; afterwards it goes back to where it came from. Escape and the
 * browser's Back close what lies on top: a question first, then the sheet.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  scene,
  sceneFrom = "phone",
  wall,
  bar,
  unsaved = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  scene?: ReactNode;
  /** "wide": only screens from 1000px have the drawing and its width; below, it is a plain sheet. */
  sceneFrom?: "phone" | "wide";
  /** What the text box is made of instead of paper: a drawing behind all of it. */
  wall?: ReactNode;
  /** Stays in view between the title and what scrolls. */
  bar?: ReactNode;
  /** Something was typed and not saved: ask before closing. */
  unsaved?: boolean;
}) {
  const t = useTranslations("Common");
  const cameFrom = useRef<HTMLElement | null>(null);
  const { leave, question, forget } = useLeaveQuestion(unsaved, () => onOpenChange(false));
  const clearToasts = useClearToasts();
  /** On phones it is a place of its own, over the whole screen. */
  const isPlace = !!scene && sceneFrom === "phone";
  useBackCloses(open, leave);
  useSheetEnds(open);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? onOpenChange(true) : leave())}>
      <Dialog.Portal>
        <Dialog.Overlay ref={inPlace} className="dimmed fixed inset-0 z-40 animate-appear" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <Dialog.Content
            ref={inPlace}
            data-sheet=""
            className={`pointer-events-auto flex w-full animate-rise flex-col outline-none ${
              isPlace
                ? "h-dvh bg-background sm:h-auto sm:max-h-full sm:max-w-[60rem]"
                : `max-h-[calc(96dvh-var(--toasts,0px))] sm:max-h-full ${
                    scene
                      ? "min-[1000px]:max-w-[60rem] sm:max-[999px]:max-w-[34rem]"
                      : "panel sm:max-w-[34rem]"
                  }`
            }`}
            onOpenAutoFocus={() => {
              cameFrom.current = document.activeElement as HTMLElement | null;
              clearToasts?.();
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              forget();
              focusBack(cameFrom.current);
            }}
            onEscapeKeyDown={(e) => {
              e.preventDefault();
              closeTopLayer();
            }}
            onInteractOutside={(e) => {
              // A message with "Undo" lies over the sheet: pressing it is not leaving. It may
              // be gone from the page by now, so look for the message, not for its place.
              if ((e.target as HTMLElement | null)?.closest("[data-toast]")) e.preventDefault();
            }}
            {...(description ? {} : { "aria-describedby": undefined })}
          >
            {scene && !isPlace ? (
              <div className="hidden shrink-0 min-[1000px]:block">{scene}</div>
            ) : (
              scene
            )}
            <div
              className={`relative isolate flex min-h-0 flex-1 flex-col gap-2 ${scene ? "panel" : ""}`}
            >
              {wall ? (
                <div
                  aria-hidden="true"
                  // up to the frame: without a scene the padding of the panel lies around this box
                  className={`absolute -z-10 ${scene ? "top-0 -right-(--u) -bottom-(--u) left-0" : "-inset-(--inset)"}`}
                >
                  {wall}
                </div>
              ) : null}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 pt-2">
                  <Dialog.Title className="text-lead font-bold">{title}</Dialog.Title>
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
              {bar}
              {/* the margin leaves room for the focus ring at the edges */}
              <div className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
                {children}
              </div>
              {question ? (
                <div className={wall ? "plate w-full" : "w-full"}>{question}</div>
              ) : footer ? (
                <div className="flex flex-wrap items-center justify-end gap-2 pb-[env(safe-area-inset-bottom)]">
                  {footer}
                </div>
              ) : null}
            </div>
            <ToastOutlet />
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
