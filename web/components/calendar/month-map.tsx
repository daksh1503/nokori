"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { useSheets } from "@/components/sheets";
import { SceneBox, useScene } from "@/components/town/scene";
import { useDoor } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import type { DateString, Job, LimitSettings, VacationPeriod } from "@/lib/api";
import { addDays, startOfWeek } from "@/lib/dates";
import { townDays } from "@/lib/facts";
import { TownMap } from "@/lib/pixel/map";
import { MARGIN, Road, roadPlanFor } from "@/lib/pixel/road";

import { DayPlot, extraHeight, useTimeLabels } from "./day-plot";
import { holds, type Days } from "./days";
import { labelSizes } from "./labels";
import { MapScene, type MapView } from "./map-scene";
import { RoadWords } from "./road-words";
import { isInFlow, bringIntoView, usePrevious, type Opening } from "./scrolling";
import type { LoadedDays } from "./use-days";
import { useTextScale } from "./use-text-scale";

/** Until the box is measured, and in tests: a phone 390 px wide. */
const PHONE = { unit: 2, width: 195 };

/** Outline of a label and the gap above it; the room for the keys above and below the map. */
const LABEL_RIM = 4;
const KEYS_STRIP = 62;

/** Days to bring into view. A new object is a new wish. */
export type Look = {
  days: Days;
  jump?: boolean;
  /** The box opens with words about these days. Where it does not stick, those are shown, not the map. */
  hasWords?: boolean;
};

export type MonthMapProps = {
  /** First day (a Monday) and last day (a Sunday) on the map. */
  shown: Days;
  loaded: LoadedDays;
  /** False while the days come without hours, because those may be out of date. */
  hoursKnown: boolean;
  jobs: Job[];
  vacations: VacationPeriod[];
  limits: LimitSettings;
  permit: boolean;
  today: DateString;
  now: Date;
  selected: DateString | null;
  /** The days that decide the selected one. */
  frame: Days | null;
  /** Shifts that could be given up. */
  choices: ReadonlySet<string>;
  look: Look | null;
  /** The part of the window the map can use. */
  opening: () => Opening;
  /** What the text box takes from the window: when it grows, the wished days stay in view. */
  boxHeight: number;
  onSelect: (date: DateString | null) => void;
  /** The keyboard went to a day that is not on the map yet. */
  onReach: (date: DateString) => void;
  top: ReactNode;
  bottom: ReactNode;
};

/** The town map: every week a street, every day a plot. */
export function MonthMap(props: MonthMapProps) {
  const { shown, loaded, hoursKnown, jobs, permit, today, now, selected, frame, choices } = props;
  const t = useTranslations("Calendar");
  const { lastChange } = useSheets();
  const [picture] = useState(() => new MapScene());
  const view = useRef<Omit<MapView, "top" | "bottom"> | null>(null);
  const scene = useScene((drawing, grid) => {
    if (!view.current) return;
    const box = drawing.g.canvas.getBoundingClientRect();
    const seen = drawing.still ? { top: 0, bottom: grid.height } : seenPart(box, grid.unit);
    picture.draw(drawing, { ...view.current, ...seen });
  }, "map");
  const { unit, width } = scene.grid ?? PHONE;

  const jobOf = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);
  const { days: allDays, over } = loaded.calendar;
  const days = useMemo(() => allDays.filter((d) => holds(shown, d.date)), [allDays, shown]);
  const timeLabels = useTimeLabels();
  const cellWidth = ((width - MARGIN * 2) / 7) * unit;
  const textScale = useTextScale();
  const sizes = useMemo(() => labelSizes(cellWidth, textScale), [cellWidth, textScale]);
  const labels = days.map((d) =>
    timeLabels({ date: d.date, shifts: loaded.shifts, jobs: jobOf, sizes }),
  );
  const extra = rowsOf(labels)
    .map((row) => Math.ceil(Math.max(...row.map((l) => extraHeight(l, sizes))) / unit))
    .join();
  const road = useMemo(() => {
    const room = {
      plate: sizes.plate.height,
      sign: sizes.sign.height,
      times: sizes.times.line + LABEL_RIM,
      strip: KEYS_STRIP * textScale,
    };
    const extras = extra.split(",").map(Number);
    return new Road(roadPlanFor({ unit, width }, shown.from, days.length, extras, room));
  }, [unit, width, shown.from, days.length, extra, sizes, textScale]);
  const map = useMemo(() => {
    // Snow says "no time left" and grass "time left": without the hours the earth is bare.
    const town = townDays(days, loaded.shifts, jobs, today, now).map((d) =>
      !hoursKnown ? { ...d, past: true } : permit ? d : { ...d, room: false },
    );
    return new TownMap({ days: town, over, frame: null }, road);
  }, [days, loaded.shifts, hoursKnown, jobs, today, now, permit, over, road]);
  const [from, to] = [frame?.from, frame?.to];
  const framed = useMemo(() => (from && to ? map.withFrame({ from, to }) : map), [map, from, to]);
  const groundKey = useMemo(
    () =>
      JSON.stringify([
        road.plan,
        over,
        map.data.days.map((d) => [d.past, d.room, d.vacation, d.shops]),
      ]),
    [road, over, map],
  );
  // Before the scene draws: it paints what is newest.
  useLayoutEffect(() => {
    view.current = { map: framed, hoursKnown, groundKey, selected, today, choices };
  });

  useDoor(!!scene.stage, { leave: () => doorPoint(), arrive: () => doorPoint() });
  const doorPoint = () => {
    const box = scene.canvasRef.current?.getBoundingClientRect();
    const at = picture.walker();
    if (!box || !at) return null;
    const y = Math.max(0, Math.min(window.innerHeight, box.top + at.y * unit));
    return { x: box.left + at.x * unit, y };
  };

  useChangeShown(picture, lastChange);
  useLooking(props, road, unit, scene.boxRef);

  const keys = useDayKeys(props, scene.boxRef);
  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className="min-w-0 bg-background"
      style={
        { "--u": `${PHONE.unit}px`, height: `calc(var(--u) * ${road.height})` } as CSSProperties
      }
    >
      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-3 pt-1.5">
        {props.top}
      </div>
      <div role="grid" aria-label={t("map")} onKeyDown={keys.onKeyDown} onFocus={keys.onFocus}>
        {rowsOf(days).map((week, r) => (
          <div
            key={week[0]!.date}
            role="row"
            className="absolute inset-x-0"
            style={{ top: `calc(var(--u) * ${road.rowTop(r)})` }}
          >
            {week.map((day, c) => (
              <DayPlot
                key={day.date}
                day={day}
                labels={labels[r * 7 + c]!}
                shifts={loaded.shifts}
                jobs={jobOf}
                road={road}
                sizes={sizes}
                row={r}
                column={c}
                permit={permit}
                over={over.some((s) => holds(s, day.date))}
                today={today}
                selected={selected === day.date}
                focusable={keys.cursor === day.date}
                onSelect={props.onSelect}
              />
            ))}
          </div>
        ))}
      </div>
      <RoadWords
        {...props}
        road={road}
        unit={unit}
        over={over}
        textScale={textScale}
        walkerDate={selected ?? today}
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-3 pb-1.5">
        {props.bottom}
      </div>
    </SceneBox>
  );
}

const rowsOf = <T,>(days: T[]): T[][] =>
  Array.from({ length: Math.ceil(days.length / 7) }, (_, r) => days.slice(r * 7, r * 7 + 7));

/** What the window shows of the map, in dots, with half a window more on both sides. */
function seenPart(box: DOMRect, unit: number) {
  const more = window.innerHeight / 2;
  return { top: (-box.top - more) / unit, bottom: (window.innerHeight - box.top + more) / unit };
}

/** Shows a shift that was just added or removed as it happens; not one from before this visit. */
function useChangeShown(picture: MapScene, lastChange: ReturnType<typeof useSheets>["lastChange"]) {
  const [atStart] = useState(lastChange);
  useEffect(() => {
    if (!lastChange || lastChange === atStart) return;
    if (lastChange.kind === "removed") picture.clear(lastChange.shift.date);
    else picture.build(lastChange.shift.id);
  }, [picture, lastChange, atStart]);
}

/** Keeps the page still when earlier weeks come in above, and brings wished days into view. */
function useLooking(
  { shown, look, opening, boxHeight }: MonthMapProps,
  road: Road,
  unit: number,
  boxRef: RefObject<HTMLDivElement | null>,
) {
  const before = usePrevious(shown.from);
  useLayoutEffect(() => {
    const plot = shown.from < before.current ? road.plot(before.current) : undefined;
    if (plot) window.scrollBy(0, (plot.y - road.rowTop(0)) * unit);
  }, [shown.from, before, road, unit]);

  const leftAlone = useScrolledByHand(look);
  const done = useRef<{ look: Look; boxHeight: number } | null>(null);
  useEffect(() => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!look || !box) return;
    if (look.hasWords && isInFlow(boxRef.current!)) return;
    const again = done.current?.look === look;
    if (again && (done.current!.boxHeight >= boxHeight || leftAlone.current)) return;
    const [first, last] = [road.plot(look.days.from), road.plot(look.days.to)];
    if (!first && !last) return;
    done.current = { look, boxHeight };
    const top = road.rowTop(first?.r ?? 0) - 3;
    const bottom = road.roadY(last?.r ?? road.rows - 1) + 11;
    bringIntoView(box.top + top * unit, box.top + bottom * unit, opening(), look.jump);
  }, [look, opening, road, unit, boxRef, boxHeight, leftAlone]);
}

/** Whether the student has scrolled since the last wish: then the page is not moved under them. */
function useScrolledByHand(look: Look | null): RefObject<boolean> {
  const scrolled = useRef(false);
  useEffect(() => {
    scrolled.current = false;
    const note = () => void (scrolled.current = true);
    const signs = ["wheel", "touchmove"] as const;
    for (const sign of signs) window.addEventListener(sign, note, { passive: true });
    return () => signs.forEach((sign) => window.removeEventListener(sign, note));
  }, [look]);
  return scrolled;
}

const STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
  PageUp: -28,
  PageDown: 28,
};

/** One day of the grid takes the focus; arrow keys, Home, End, Page Up and Down move it. */
function useDayKeys(
  { shown, selected, today, onReach, opening }: MonthMapProps,
  boxRef: RefObject<HTMLDivElement | null>,
) {
  const [moved, setMoved] = useState<DateString | null>(null);
  const goal = useRef<DateString | null>(null);
  const cursor = [moved, selected, today].find((d) => d && holds(shown, d)) ?? shown.from;

  // A day that was not on the map yet takes the focus when it has come.
  useEffect(() => {
    const date = goal.current;
    const button = date && boxRef.current?.querySelector<HTMLElement>(`[data-date="${date}"]`);
    if (!button) return;
    goal.current = null;
    button.focus({ preventScroll: true });
    const { top, bottom } = button.getBoundingClientRect();
    bringIntoView(top - 8, bottom, opening());
  });

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const date = (e.target as HTMLElement).closest<HTMLElement>("[data-date]")?.dataset.date;
    if (!date || e.altKey || e.ctrlKey || e.metaKey) return;
    const monday = startOfWeek(date);
    const next =
      e.key === "Home"
        ? monday
        : e.key === "End"
          ? addDays(monday, 6)
          : e.key in STEPS
            ? addDays(date, STEPS[e.key]!)
            : null;
    if (!next) return;
    e.preventDefault();
    goal.current = next;
    setMoved(next);
    if (!holds(shown, next)) onReach(next);
  };
  const onFocus = (e: FocusEvent<HTMLElement>) => {
    const date = e.target.dataset.date;
    if (date) setMoved(date);
  };
  return { cursor, onKeyDown, onFocus };
}

/** The key that shows more weeks, at the top and at the bottom of the map. */
export function MoreWeeks({
  way,
  busy,
  failed,
  onClick,
  onRetry,
}: {
  way: "earlier" | "later";
  busy: boolean;
  /** These weeks did not come. The key stays the same one, so it keeps the focus. */
  failed: boolean;
  onClick: () => void;
  onRetry: () => void;
}) {
  const t = useTranslations("Calendar");
  const tc = useTranslations("Common");
  const te = useTranslations("Errors");
  return (
    <>
      <Button
        variant="secondary"
        busy={busy ? tc("loading") : undefined}
        onClick={failed ? onRetry : onClick}
      >
        <PixelIcon name={failed ? "retry" : way === "earlier" ? "up" : "down"} />
        {failed ? te("retry") : t(way)}
      </Button>
      <span role="alert" className={failed ? "plate min-w-0 flex-1 text-tight font-bold" : ""}>
        {failed ? t(way === "earlier" ? "earlierFailed" : "laterFailed") : null}
      </span>
    </>
  );
}
