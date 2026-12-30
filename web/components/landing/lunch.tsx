"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { SceneBox } from "@/components/town/scene";
import { TownText } from "@/components/town/town-text";
import { Panel, Plate } from "@/components/ui/panel";
import { useFormat } from "@/lib/format";
import { useWords } from "@/lib/words";

import type { LunchView } from "./lunch-scene";
import { oneLine } from "./one-line";
import { SAMPLE_BUFFER_MINUTES, SAMPLE_JOBS, SAMPLE_TODAY } from "./sample";
import { useLazyScene } from "./use-lazy-scene";

const load = () => import("./lunch-scene");
const dots = (n: number) => `calc(var(--u) * ${n})`;
/** About right for a phone, until the drawings are there. */
const FIRST_GUESS = { street: 101, box: { w: 126, h: 58, insideHeight: 40 } };
const COLORS = {
  slips: [SAMPLE_JOBS.ramen.color, SAMPLE_JOBS.konbini.color],
  konbini: SAMPLE_JOBS.konbini.color,
  noodles: SAMPLE_JOBS.ramen.color,
};

/** Home as it looks inside, on a sample day. */
export function Lunch() {
  const t = useTranslations("Landing");
  const th = useTranslations("Home");
  const f = useFormat();
  const words = useWords();
  const skyRef = useRef<HTMLDivElement>(null);
  const streetRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const scene = useLazyScene(load, (grid, frame): LunchView => {
    const origin = frame.g.canvas.getBoundingClientRect();
    const place = (element: Element | null) => {
      const r = element?.getBoundingClientRect() ?? origin;
      const inDots = (cssPixels: number) => Math.round(cssPixels / grid.unit);
      return {
        x: inDots(r.left - origin.left),
        y: inDots(r.top - origin.top),
        right: inDots(r.right - origin.left),
        bottom: inDots(r.bottom - origin.top),
      };
    };
    return {
      left: SAMPLE_TODAY,
      bufferMinutes: SAMPLE_BUFFER_MINUTES,
      colors: COLORS,
      sky: place(skyRef.current).bottom,
      street: place(streetRef.current).y,
      box: place(boxRef.current),
      panelRight: place(panelRef.current).right,
    };
  });
  const { grid, module } = scene;
  const { street, box } =
    grid && module ? module.lunchSizes(grid, SAMPLE_TODAY, SAMPLE_BUFFER_MINUTES) : FIRST_GUESS;
  const today = words.today(SAMPLE_TODAY.binding);

  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      role="region"
      aria-labelledby="lunch"
      className="border-t-[length:var(--u)] border-line"
    >
      <div
        ref={skyRef}
        className="flex flex-col items-start gap-1 px-[calc(var(--u)*3)] pt-[calc(var(--u)*3)] lg:px-[calc(var(--u)*8)] lg:pt-[calc(var(--u)*6)]"
      >
        <Plate>
          <h2 id="lunch" className="font-bold">
            {t("homeTitle", { date: f.date(SAMPLE_TODAY.date, "weekday") })}
          </h2>
        </Plate>
        <TownText
          as="p"
          size={grid?.wide ? "biggest" : "big"}
          className="text-balance text-ink rim"
        >
          {today.en}
        </TownText>
        <Plate lang="ja" className="text-tight">
          {today.ja}
        </Plate>
      </div>
      <div ref={streetRef} style={{ height: dots(street) }} aria-hidden="true" />
      <div className="flex flex-col gap-[calc(var(--u)*2)] px-[calc(var(--u)*1)] pt-[calc(var(--u)*5)] pb-[calc(var(--u)*3)] lg:flex-row lg:items-start lg:gap-[calc(var(--u)*8)] lg:px-[calc(var(--u)*9)]">
        <div
          ref={boxRef}
          className="mx-auto max-w-full shrink-0 self-start lg:mx-0"
          style={{
            width: dots(box.w),
            minHeight: dots(box.h - 2),
            paddingTop: dots(box.insideHeight + 1),
            paddingInline: dots(3),
          }}
        >
          <p className="plate px-1 py-0 text-label font-bold text-pretty lg:text-tight">
            {oneLine(words.used(SAMPLE_TODAY))}{" "}
            {words.buffer(SAMPLE_TODAY.binding, SAMPLE_BUFFER_MINUTES)}
          </p>
        </div>
        <div ref={panelRef} className="mx-auto w-full max-w-[34rem] lg:mx-0 lg:flex-1">
          <Panel className="flex flex-col gap-2">
            <TownText as="h3">{t("lunchTitle")}</TownText>
            <p>
              {th("meaning", { buffer: f.duration(SAMPLE_BUFFER_MINUTES) })} {t("lunchHalf")}
            </p>
            <p>{t("lunchBody")}</p>
          </Panel>
        </div>
      </div>
    </SceneBox>
  );
}
