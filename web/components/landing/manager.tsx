"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { verdictOf } from "@/components/check/question";
import { useAnswerWords, type Answer } from "@/components/check/use-answer";
import { answerTone, useTimes } from "@/components/check-result";
import { SceneBox } from "@/components/town/scene";
import { Sprite } from "@/components/town/sprite";
import { TownText } from "@/components/town/town-text";
import { Button } from "@/components/ui/button";
import { Panel, Plate } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { useFormat } from "@/lib/format";

import type { ManagerView } from "./manager-scene";
import { oneLine } from "./one-line";
import { SAMPLE_ASKS } from "./sample";
import { dotsDown, useLazyScene } from "./use-lazy-scene";

const load = () => import("./manager-scene");
/** "now" of the sample: the questions are about the days after it. */
const NOW = { date: "2027-01-26", time: "23:30" };

const moodOf = (n: number): ManagerView["mood"] => {
  const verdict = verdictOf(SAMPLE_ASKS[n]!.check);
  return verdict === "overlap" ? "no" : verdict;
};

/** The asked shift that is the engine's own proposal: same times on its next safe day. */
function offerOf(n: number): number {
  const { question, check } = SAMPLE_ASKS[n]!;
  return SAMPLE_ASKS.findIndex(
    ({ question: q }) =>
      q.date === check.nextSafeDate && q.start === question.start && q.end === question.end,
  );
}

/** A manager asks for one more shift: three questions, and Nokori's real answers. */
export function Manager() {
  const t = useTranslations("Landing");
  const tc = useTranslations("Check");
  const f = useFormat();
  const times = useTimes();
  const [asked, setAsked] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  // "Try Fri 29 Jan" goes away when it is pressed: the focus goes on to the shift it picked.
  const [offered, setOffered] = useState(0);
  useEffect(() => {
    if (offered) boxRef.current?.querySelector<HTMLElement>("input:checked")?.focus();
  }, [offered]);
  const { question, check } = SAMPLE_ASKS[asked]!;
  const mood = moodOf(asked);
  const answer: Answer = { kind: mood, now: NOW, check, complete: true };
  const { word, ja, lines } = useAnswerWords(answer, question);
  const offer = offerOf(asked);

  const scene = useLazyScene(load, (grid, frame): ManagerView => {
    const canvas = frame.g.canvas.getBoundingClientRect();
    const box = boxRef.current?.getBoundingClientRect();
    return {
      mood,
      box: {
        left: Math.floor(((box?.left ?? 0) - canvas.left) / grid.unit),
        top: dotsDown(frame, grid, boxRef.current),
      },
    };
  });
  const { module } = scene;
  const letters = useMemo(() => module?.cutWord(word, mood) ?? null, [module, word, mood]);

  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      role="region"
      aria-labelledby="manager"
      className="border-t-[length:var(--u)] border-line pb-3 min-[1000px]:flex min-[1000px]:min-h-[calc(var(--u)*236)] min-[1000px]:flex-col min-[1000px]:justify-center min-[1000px]:pb-0"
    >
      <div className="min-[1000px]:mr-[calc(var(--u)*6)] min-[1000px]:w-[34rem] min-[1000px]:self-end">
        <div className="flex min-h-[calc(var(--u)*122)] flex-col items-start gap-2 px-2 pt-3 min-[1000px]:min-h-0 min-[1000px]:px-0">
          <Plate>
            <TownText as="h2" id="manager" className="text-balance">
              {t("managerTitle")}
            </TownText>
          </Plate>
          <div className="flex min-h-[calc(var(--u)*33)] items-center gap-3">
            {letters ? (
              <Sprite pic={letters} lit />
            ) : (
              <TownText size="big" aria-hidden="true" className="rim">
                {word}
              </TownText>
            )}
          </div>
        </div>
        <div
          ref={boxRef}
          className="mx-auto w-[calc(100%-16px)] max-w-[34rem] min-[1000px]:mt-3 min-[1000px]:w-full"
        >
          <Panel className="flex flex-col gap-3">
            <Segmented
              label={t("managerPick")}
              value={String(asked)}
              onChange={(v) => setAsked(Number(v))}
              options={SAMPLE_ASKS.map(({ question: q }, i) => ({
                value: String(i),
                label: tc("overlapItem", { date: f.date(q.date, "weekday"), times: times(q) }),
              }))}
            />
            <div className="flex min-h-[9.5rem] flex-col items-start gap-2" aria-live="polite">
              <p className={`text-lead font-bold ${answerTone[mood] ?? ""}`}>
                {word} <span lang="ja">{ja}</span>
              </p>
              <p>{oneLine(lines.join(" "))}</p>
              {offer >= 0 ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setAsked(offer);
                    setOffered((n) => n + 1);
                  }}
                >
                  {tc("nextDay", { date: f.date(SAMPLE_ASKS[offer]!.question.date, "weekday") })}
                </Button>
              ) : null}
            </div>
            <p>{t("managerBody")}</p>
          </Panel>
        </div>
      </div>
    </SceneBox>
  );
}
