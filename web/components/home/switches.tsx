"use client";

import { useTranslations } from "next-intl";

import { Sprite } from "@/components/town/sprite";
import { useToast } from "@/components/ui/toast";
import { useMovement, useNight } from "@/lib/movement";
import { catSprites } from "@/lib/pixel/sprites";
import { moonPic, sunPic } from "@/lib/pixel/town";
import { saveThemeChoice } from "@/lib/theme";

const catAwake = () => catSprites().sit[0]!;
const catAsleep = () => catSprites().loaf[1]!;

const switchClass =
  "flex min-h-11 min-w-11 cursor-pointer touch-manipulation flex-col items-center justify-end gap-0.5 active:translate-y-(--u)";
const labelClass = "plate px-1 py-0 text-center text-label font-bold";

/** The sun or the moon turns day and night; the cat stops and starts all movement. */
export function Switches() {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1 min-[1000px]:flex-row min-[1000px]:gap-3">
      <SkySwitch />
      <CatSwitch />
    </div>
  );
}

function SkySwitch() {
  const t = useTranslations("Home");
  const night = useNight();
  return (
    <button
      type="button"
      className={switchClass}
      aria-label={night ? t("nightName") : t("dayName")}
      onClick={() => saveThemeChoice(night ? "light" : "dark")}
    >
      <Sprite key={night ? "moon" : "sun"} pic={night ? moonPic : sunPic} lit />
      <span className={labelClass}>{night ? t("night") : t("day")}</span>
    </button>
  );
}

function CatSwitch() {
  const t = useTranslations("Home");
  const toast = useToast();
  const { moving, reduced, setMoving } = useMovement();
  const label = moving ? t("movementOn") : t("movementOff");
  const toggle = () => {
    if (reduced) toast({ kind: "success", message: t("movementFixed") });
    else setMoving(!moving);
  };
  return (
    <button
      type="button"
      className={switchClass}
      aria-label={reduced ? t("movementFixedName", { label }) : undefined}
      aria-disabled={reduced || undefined}
      onClick={toggle}
    >
      <Sprite pic={moving ? catAwake : catAsleep} lit />
      <span className={`${labelClass} max-[369px]:w-min`}>{label}</span>
    </button>
  );
}
