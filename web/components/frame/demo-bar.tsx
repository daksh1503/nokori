"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { SceneBox, useScene } from "@/components/town/scene";
import { Sign } from "@/components/ui/panel";
import { usePathname } from "@/i18n/navigation";
import { todayIn } from "@/lib/dates";
import { useFormat } from "@/lib/format";

import { abovePic, aboveOf } from "./demo-scene";
import { SignOutButton } from "./sign-out-button";
import { useUser } from "./user";

/** When the demo ends, on the clock of the student. */
function useDemoWords(): string {
  const t = useTranslations("Demo");
  const f = useFormat();
  const { demoExpiresAt, timezone } = useUser();
  if (!demoExpiresAt) return t("banner");
  const end = new Date(demoExpiresAt);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(end);
  return t("bannerUntil", { date: f.date(todayIn(timezone, end), "weekday"), time });
}

/**
 * The sign of the demo: a board on two cords over every screen, hanging from
 * what is above it there. The row is 44px high, and so is the way out.
 */
export function DemoBar() {
  const t = useTranslations("Demo");
  const words = useDemoWords();
  const above = aboveOf(usePathname());
  const signRef = useRef<HTMLDivElement>(null);
  const { boxRef, canvasRef } = useScene(({ g, stage }, { unit, width, height }) => {
    const sign = signRef.current;
    if (!sign) return;
    const dots = (cssPixels: number) => Math.round(cssPixels / unit);
    const at = {
      x: dots(sign.offsetLeft),
      y: dots(sign.offsetTop),
      width: dots(sign.offsetWidth),
    };
    const key = [above, width, height, at.x, at.y, at.width].join();
    g.drawImage(
      stage.layer(key, () => abovePic(width, height, above, at)),
      0,
      0,
    );
  });
  return (
    <aside aria-label={t("label")} className="shrink-0">
      <SceneBox
        boxRef={boxRef}
        canvasRef={canvasRef}
        className="flex min-h-11 items-center justify-center px-1"
      >
        <div ref={signRef} className="mt-1 flex min-w-0">
          <Sign className="min-w-0 gap-1! text-label">
            <span className="min-w-0 font-medium">{words}</span>
            {/* the board is lower than a finger needs: the key reaches over its edges */}
            <SignOutButton
              className="-mt-3 -mb-2 min-h-11! shrink-0 pt-1! pb-0! text-label"
              label={t("leave")}
            />
          </Sign>
        </div>
      </SceneBox>
    </aside>
  );
}
