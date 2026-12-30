"use client";

import { useTranslations } from "next-intl";
import { useMemo, useRef, type ReactNode } from "react";

import { SceneBox } from "@/components/town/scene";
import { TownText } from "@/components/town/town-text";
import { Panel, Plate, Sign } from "@/components/ui/panel";
import { useFormat } from "@/lib/format";
import type { TownDay } from "@/lib/pixel/model";
import { Road, roadPlanFor } from "@/lib/pixel/road";

import { oneLine } from "./one-line";
import type { RuleView } from "./rule-scene";
import { FIRST_WEEK, SAMPLE_DAYS, SAMPLE_JOBS, SECOND_WEEK, WORST_WINDOW } from "./sample";
import type { SampleWindow } from "./sample";
import { useJobNames } from "./use-job-names";
import { useTextScale } from "@/components/calendar/use-text-scale";
import { dotsDown, useLazyScene } from "./use-lazy-scene";

const load = () => import("./rule-scene");
const dots = (n: number) => `calc(var(--u) * ${n})`;
/** Free dots above the first street, for the wires and the tree tops. */
const ABOVE = 6;
/** Narrower than this, a day plate has room for the number only. */
const WEEKDAY_FROM = 370;
const OVER = { from: WORST_WINDOW.windowStart, to: WORST_WINDOW.date };

/** The rule: two weeks that look fine, and the 7 days across them that are not. */
export function Rule() {
  const t = useTranslations("Landing");
  const f = useFormat();
  const jobs = useJobNames();
  const mapRef = useRef<HTMLDivElement>(null);
  const days = useMemo<TownDay[]>(
    () =>
      SAMPLE_DAYS.map(({ date, job }) => ({
        date,
        // neither snow nor a wooden sign, which speak of time left: the scene paves these days
        past: true,
        today: false,
        room: false,
        vacation: false,
        shops: job
          ? [{ id: date, color: SAMPLE_JOBS[job].color, letter: jobs[job].charAt(0), done: false }]
          : [],
      })),
    [jobs],
  );
  const road = useRef<Road | null>(null);
  const scene = useLazyScene(
    load,
    (grid, frame): RuleView => ({
      days,
      over: OVER,
      road: (road.current = roadFor(grid, road.current)),
      top: dotsDown(frame, grid, mapRef.current),
    }),
    "map",
  );
  const { grid } = scene;
  const plan = useMemo(() => (grid ? roadFor(grid, null) : null), [grid]);
  const used = (w: SampleWindow) => f.duration(w.window.usedMinutes);

  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      role="region"
      aria-labelledby="rule"
      className="border-t-[length:var(--u)] border-line pb-3 lg:pb-10"
    >
      <div className="mx-auto max-w-[34rem] px-2 pt-3 text-center lg:pt-8">
        <Plate className="inline-block px-3">
          <TownText as="h2" id="rule" className="text-balance">
            {t("ruleTitle")}
          </TownText>
        </Plate>
      </div>
      <div
        ref={mapRef}
        aria-hidden="true"
        className="relative"
        style={{ height: dots(plan ? plan.height : 150) }}
      >
        {plan && grid ? <MapLabels road={plan} unit={grid.unit} /> : null}
      </div>
      <Panel className="mx-auto w-[calc(100%-16px)] max-w-[34rem] lg:max-w-[66rem]">
        <p className="text-lead font-bold text-pretty">
          {t("ruleProof", {
            first: used(FIRST_WEEK),
            second: used(SECOND_WEEK),
            range: oneLine(f.range(OVER.from, OVER.to)),
            worst: used(WORST_WINDOW),
            over: f.duration(WORST_WINDOW.window.remainingMinutes),
          })}
        </p>
        <dl className="mt-3 grid gap-3 lg:grid-cols-3 lg:gap-6">
          <Fact term={t("anyTitle")}>{t("anyBody")}</Fact>
          <Fact term={t("jobsTitle")}>{t("jobsBody")}</Fact>
          <Fact term={t("vacationTitle")}>{t("vacationBody")}</Fact>
        </dl>
      </Panel>
    </SceneBox>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-bold">{term}</dt>
      <dd className="text-pretty">{children}</dd>
    </div>
  );
}

type Size = { wide: boolean; unit: number; width: number };

/** The road for this width; the same one again while the width stays. */
function roadFor(grid: Size, kept: Road | null): Road {
  if (kept?.width === grid.width) return kept;
  const plan = roadPlanFor(grid, FIRST_WEEK.windowStart, SAMPLE_DAYS.length);
  return new Road({ ...plan, top: ABOVE });
}

/** The day plates, the total of each calendar week, and what the futon says. */
function MapLabels({ road, unit }: { road: Road; unit: number }) {
  const t = useTranslations("Landing");
  const tf = useTranslations("Facts");
  const textScale = useTextScale();
  const f = useFormat();
  const total = (w: SampleWindow) =>
    t("weekTotal", {
      range: f.range(w.windowStart, w.date),
      used: f.duration(w.window.usedMinutes),
    });
  /** The middle of some plots of one row, on the road. */
  const onRoad = (first: number, last: number) => ({
    left: dots((road.plots[first]!.x + road.plots[last]!.x) / 2),
    top: dots(road.roadY(road.plots[first]!.r)),
  });
  const label = "absolute w-max -translate-x-1/2 -translate-y-1/2 text-label lg:text-tight";
  return (
    <>
      {road.plots.map((plot) => (
        <Sign
          key={plot.date}
          tone="blue"
          className="absolute w-max -translate-x-1/2 text-label"
          style={{ left: dots(plot.x), top: dots(plot.y - 2) }}
        >
          {road.width * unit >= WEEKDAY_FROM * textScale
            ? `${f.date(plot.date, "weekdayShort")} `
            : null}
          {Number(plot.date.slice(8))}
        </Sign>
      ))}
      <Sign className={label} style={onRoad(0, 2)}>
        {total(FIRST_WEEK)}
      </Sign>
      <Plate className={`${label} font-bold text-status-over`} style={onRoad(3, 6)}>
        {tf("over", { time: f.duration(WORST_WINDOW.window.remainingMinutes) })}
      </Plate>
      <Plate className={`${label} font-bold text-status-over`} style={onRoad(7, 9)}>
        {total(WORST_WINDOW)}
      </Plate>
      <Sign className={label} style={onRoad(10, 13)}>
        {total(SECOND_WEEK)}
      </Sign>
    </>
  );
}
