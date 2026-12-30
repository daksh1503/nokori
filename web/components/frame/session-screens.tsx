"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { SceneBox, useScene } from "@/components/town/scene";
import { Sprite } from "@/components/town/sprite";
import { Button } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import { sparrowSprites } from "@/lib/pixel/sprites";

import { DarkStreet } from "./dark-street";
import { drawWaitingSky } from "./waiting-scene";

const sparrow = () => sparrowSprites()[0];

/** Longer than an answer takes on a slow phone network. */
const PATIENCE_MS = 8_000;

/** While Nokori asks who is there: the sparrow hops on its sign, under the sky. */
export function CheckingSession({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("Session");
  const te = useTranslations("Errors");
  const scene = useScene(drawWaitingSky);
  const [tries, setTries] = useState(1);
  /** The try that has taken too long; 0 while the first one is still in time. */
  const [lateTry, setLateTry] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setLateTry(tries), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [tries]);
  return (
    <main className="flex flex-1 flex-col">
      <SceneBox
        boxRef={scene.boxRef}
        canvasRef={scene.canvasRef}
        className="flex min-h-svh flex-1 flex-col items-center justify-center p-4"
      >
        <Sprite pic={sparrow} lit className="animate-hop" />
        <Plate role="status" className="max-w-full text-center text-lead font-bold">
          {t("checking")}
          {lateTry ? <span className="block text-read font-medium">{t("slow")}</span> : null}
        </Plate>
        {lateTry ? (
          <Button
            className="mt-2"
            busy={lateTry < tries ? t("trying") : undefined}
            onClick={() => {
              setTries(tries + 1);
              onRetry();
            }}
          >
            {te("retry")}
          </Button>
        ) : null}
      </SceneBox>
    </main>
  );
}

/** Nokori cannot be reached, or does not answer. */
export function SessionDown({
  error,
  retrying,
  onRetry,
}: {
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("Session");
  const te = useTranslations("Errors");
  const offline = error instanceof TypeError; // fetch failed: network
  return (
    <main className="flex flex-1 flex-col">
      <DarkStreet
        alert
        title={t(offline ? "offlineTitle" : "downTitle")}
        what={t(offline ? "offlineBody" : "downBody")}
      >
        <p>{t("advice")}</p>
        <Button busy={retrying ? t("trying") : undefined} onClick={onRetry}>
          {te("retry")}
        </Button>
      </DarkStreet>
    </main>
  );
}
