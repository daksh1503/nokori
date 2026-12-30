"use client";

import { useTranslations } from "next-intl";
import { useRef, type ReactNode } from "react";

import { SceneBox } from "@/components/town/scene";
import { TownText } from "@/components/town/town-text";
import { Panel, Plate } from "@/components/ui/panel";

import type { EndingView } from "./ending-scene";
import { dotsDown, useLazyScene } from "./use-lazy-scene";

const load = () => import("./ending-scene");
/** From the kerb down to the text box, in dots. */
const PAVEMENT = 18;

/** The last screen: what the name means, the way in again, and the small print. */
export function Ending({ children }: { children: ReactNode }) {
  const t = useTranslations("Landing");
  const tc = useTranslations("Common");
  const panelRef = useRef<HTMLDivElement>(null);
  const scene = useLazyScene(load, (grid, frame): EndingView => ({
    ground: dotsDown(frame, grid, panelRef.current) - PAVEMENT,
  }));
  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      role="region"
      aria-labelledby="ending"
      className="border-t-[length:var(--u)] border-line pb-[max(12px,env(safe-area-inset-bottom))] lg:pb-10"
    >
      <div className="flex min-h-[calc(var(--u)*116)] flex-col items-center px-2 pt-3 text-center lg:min-h-[calc(var(--u)*156)] lg:pt-8">
        <Plate className="max-w-[34rem] px-3">
          <TownText as="h2" id="ending" className="text-balance">
            {t("endingTitle")}
          </TownText>
          <span lang="ja" className="font-bold">
            {tc("appNameJa")}
          </span>
        </Plate>
      </div>
      <div ref={panelRef} className="mx-auto w-[calc(100%-16px)] max-w-[34rem]">
        <Panel className="flex flex-col gap-3">
          <p className="font-bold">{t("demoBody")}</p>
          {children}
          <p>{t("privacy")}</p>
          <p>{t("installHint")}</p>
          <p className="border-t-2 border-line pt-3">{tc("disclaimer")}</p>
        </Panel>
      </div>
    </SceneBox>
  );
}
