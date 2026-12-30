"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, type ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { SceneBox, useScene } from "@/components/town/scene";
import { Sprite } from "@/components/town/sprite";
import { TownText } from "@/components/town/town-text";
import { Plate } from "@/components/ui/panel";
import { inPlace, useSheetEnds } from "@/components/ui/in-place";
import { ToastOutlet, useClearToasts } from "@/components/ui/toast";
import { cutLetters, LETTER_SHADES } from "@/lib/pixel/things";
import { focusBack } from "@/lib/focus-back";
import { closeTopLayer, useBackCloses } from "@/lib/use-back-closes";

import { shopPlace, ShopScene, type Adding, type ShopMood } from "./check-scene";
import type { AnswerKind, AnswerWords } from "./use-answer";
import { useShortScreen } from "./use-short-screen";

/**
 * A place of its own in the town, over the whole screen: the shop at the back,
 * the answer in front of it, the text box below, or beside the shop on wide
 * screens. Focus goes back to where it came from.
 */
export function CheckStage({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const cameFrom = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  useSheetEnds(open);
  const clearToasts = useClearToasts();
  useBackCloses(open, onClose);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        {/* it comes with the picture; at once, it would be an empty sheet of sky for a moment */}
        <Dialog.Overlay ref={inPlace} className="fixed inset-0 z-40 animate-appear bg-background" />
        <Dialog.Content
          ref={(box) => {
            content.current = box;
            inPlace(box);
          }}
          data-sheet=""
          tabIndex={-1}
          className="fixed inset-0 top-[var(--toasts,0px)] z-50 animate-appear overflow-y-auto bg-background outline-none"
          onOpenAutoFocus={(e) => {
            cameFrom.current = document.activeElement as HTMLElement | null;
            e.preventDefault();
            content.current?.focus();
            clearToasts?.();
          }}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            closeTopLayer();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            focusBack(cameFrom.current);
          }}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <Dialog.Description className="sr-only">{description}</Dialog.Description>
          {children}
          <ToastOutlet />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Lower than this, the answer is one line beside "Back" and the rest scrolls. */
const SHORT = 600;
const SCROLLS =
  "-mx-2 flex min-h-0 flex-1 gap-2 overflow-y-auto overscroll-contain px-2 pb-2 *:shrink-0";

const moods: Partial<Record<AnswerKind, ShopMood>> = {
  checking: "asking",
  yes: "yes",
  no: "no",
  overlap: "no",
  risky: "risky",
  permit: "permit",
};

/**
 * The scene with the word of the answer, and the text box: `top`, then the choices.
 * `instead` takes the place of the choices, without changing the size of the box.
 */
export function CheckShop({
  title,
  asked,
  kind,
  words,
  line,
  top,
  children,
  instead,
  adding,
}: {
  title: string;
  /** The day and the times in question. */
  asked: ReactNode;
  kind: AnswerKind;
  words: AnswerWords;
  /** The whole answer in one line. */
  line: ReactNode;
  /** The answer in full and what to do next; it stays in view when there is room. */
  top: ReactNode;
  children: ReactNode;
  instead?: ReactNode;
  /** The shift is being added; the shop shows it. */
  adding: Adding | null;
}) {
  const t = useTranslations("Common");
  const isShort = useShortScreen(SHORT);
  const box = useRef<HTMLElement>(null);
  const shop = useRef<ShopScene | null>(null);
  const mood = moods[kind] ?? "doubt";
  const scene = useScene((frame, grid) => {
    const { offsetLeft = 0, offsetTop = 0 } = box.current ?? {};
    const at = { left: Math.floor(offsetLeft / grid.unit), top: Math.floor(offsetTop / grid.unit) };
    shop.current?.draw(frame, shopPlace(grid, at), mood);
  });
  const { stage } = scene;
  useEffect(() => {
    if (!stage) return;
    shop.current = new ShopScene(stage);
    stage.redraw();
    return () => {
      shop.current = null;
    };
  }, [stage]);
  useEffect(() => shop.current?.show(mood), [stage, mood]);
  useEffect(() => shop.current?.add(adding), [stage, adding]);

  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className={`flex h-dvh flex-col ${isShort ? "" : "min-h-[36rem]"}`}
    >
      <header className="flex items-center gap-2 p-2 pt-[max(8px,env(safe-area-inset-top))]">
        <Dialog.Close className="btn shrink-0">
          <PixelIcon name="back" />
          {t("back")}
        </Dialog.Close>
        <Plate aria-hidden="true" className="min-w-0 text-tight">
          {isShort ? (
            line
          ) : (
            <>
              <span className="block">{title}</span>
              {asked}
            </>
          )}
        </Plate>
      </header>
      <div className="flex min-h-0 flex-1 flex-col min-[1000px]:mr-[calc(var(--u)*6)] min-[1000px]:w-[34rem] min-[1000px]:justify-center min-[1000px]:self-end">
        {isShort ? null : (
          <div className="flex min-h-[calc(var(--u)*66)] flex-[1_0_auto] flex-wrap content-start items-start gap-2 px-2 min-[1000px]:min-h-0 min-[1000px]:flex-none min-[1000px]:items-center min-[1000px]:gap-4 min-[1000px]:pb-3">
            <Word word={words.word} kind={kind} />
            {words.ja ? (
              <Plate lang="ja" className="ml-auto text-tight min-[1000px]:ml-0">
                {words.ja}
              </Plate>
            ) : null}
          </div>
        )}
        <section
          ref={box}
          className="panel mx-auto flex min-h-0 w-full max-w-[34rem] flex-[0_1_auto] flex-col gap-2 pb-[max(var(--inset),env(safe-area-inset-bottom))]"
        >
          {/* the same boxes in both cases, so that nothing typed is lost when a keyboard opens */}
          <div className={isShort ? `${SCROLLS} flex-col` : "contents"}>
            {top}
            <div
              className={
                isShort ? "" : "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] *:[grid-area:1/1]"
              }
            >
              <div
                aria-hidden={instead ? true : undefined}
                className={`flex flex-col gap-1 ${isShort ? "" : SCROLLS} ${
                  instead ? (isShort ? "hidden" : "invisible") : ""
                }`}
              >
                {children}
              </div>
              {instead}
            </div>
          </div>
        </section>
      </div>
    </SceneBox>
  );
}

/** The answer as HTML text; the hand-cut letters take its place once they are drawn. */
function Word({ word, kind }: { word: string; kind: AnswerKind }) {
  const cut = useMemo(() => {
    const shades = kind === "yes" ? "yes" : kind === "risky" ? "risky" : "no";
    const letters = word ? cutLetters(word, LETTER_SHADES[shades]) : null;
    return letters && (() => letters);
  }, [word, kind]);
  return (
    <p className="min-h-[calc(var(--u)*33)]">
      {cut ? <Sprite pic={cut} lit className="peer" /> : null}
      <TownText size="big" className="rim peer-[:not([width='0'])]:sr-only">
        {word}
      </TownText>
    </p>
  );
}
