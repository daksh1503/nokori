"use client";

import { AlertOctagon, AlertTriangle, CheckCircle2, MoveHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import { Link } from "@/i18n/navigation";
import type { Job, OutlookDay, Shift, Status } from "@/lib/api";
import { weekday } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { stationMeter, stations } from "@/lib/line";
import {
  clampIndex,
  columnDate,
  level,
  LIMIT_AT,
  PAST,
  SPAN,
  startIndex,
  weekOf,
} from "@/lib/rolling";
import { glow, pct, segmentsOn } from "@/lib/track";

const ink: Record<Status, string> = {
  ok: "var(--deck-ok)",
  caution: "var(--deck-caution)",
  over: "var(--deck-over)",
};
const Icons = { ok: CheckCircle2, caution: AlertTriangle, over: AlertOctagon };

/**
 * The rolling window (SPEC §9.2): the last 6 and next 28 days as strips of
 * sky with the user's shifts glowing in them, a line showing how full each
 * day's 7-day window is, and a glass window to drag over it. It reads out
 * the outlook the rules engine worked out; nothing here adds up hours.
 */
export function RollingWindow({
  outlook,
  shifts,
  jobs,
  minute,
  intro = false,
  pending = false,
}: {
  outlook: OutlookDay[];
  shifts?: Shift[];
  jobs: Job[];
  minute: number;
  /** Once per page load, the lens rolls from today to the week that matters. */
  intro?: boolean;
  /** The figures are on their way: the same frame, with nothing claimed in it. */
  pending?: boolean;
}) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const columns = outlook.length + PAST;
  // Where the lens starts, in columns. Between days while it is dragged.
  const [pos, setPos] = useState(() => (intro ? 0 : startIndex(outlook)));
  const [mode, setMode] = useState<"roll" | "glide" | "drag" | "jump">(intro ? "roll" : "glide");
  const touched = useRef(false);
  useEffect(() => {
    if (!intro || pending) return;
    const id = setTimeout(() => {
      if (!touched.current) setPos(startIndex(outlook));
    }, 700);
    return () => clearTimeout(id);
    // Once, on arrival: later data must not move a lens someone is reading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const move = (how: "glide" | "drag" | "jump", to: number) => {
    touched.current = true;
    setMode(how);
    setPos(to);
  };
  const at = clampIndex(Math.round(pos), outlook.length);
  const day = outlook[at]!;
  const m = stationMeter(day);
  const area = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  /** Where the lens was when the pointer went down. */
  const origin = useRef(0);

  const spare = (d: OutlookDay) => {
    const x = stationMeter(d);
    const time = f.duration(x.remainingMinutes);
    if (x.status === "over") return t("lineOver", { time });
    if (x.remainingMinutes === 0) return t("lineAtLimit");
    return x.status === "caution" ? t("fixCaution", { time }) : t("lineSpare", { time });
  };
  const used = (d: OutlookDay) => {
    const x = stationMeter(d);
    return t("dayUsed", { used: f.duration(x.usedMinutes), cap: f.duration(x.capMinutes) });
  };
  const dates = (d: OutlookDay) => {
    const x = stationMeter(d);
    return x.rule === "vacation_daily_cap" && x.date
      ? f.date(x.date, "weekday")
      : f.rangeShort(d.windowStart, d.date);
  };

  const signal = (s: Status) =>
    t(s === "over" ? "signalOver" : s === "caution" ? "signalCaution" : "signalOk");

  /** Puts the lens under the pointer: smooth while dragging, on a day when let go. */
  const follow = (clientX: number, how: "glide" | "drag", settle = false) => {
    const box = area.current!.getBoundingClientRect();
    const start = ((clientX - box.left) / box.width) * columns - SPAN / 2;
    const kept = clampIndex(start, outlook.length);
    move(how, settle ? Math.round(kept) : kept);
  };

  // Keyboard moves are instant.
  const step = (by: number) => move("jump", clampIndex(at + by, outlook.length));

  const Icon = Icons[m.status];
  const weeks = useMemo(() => stations(outlook), [outlook]);
  const motion = {
    roll: "transition-transform duration-[1100ms] ease-(--ease-in-out)",
    glide: "transition-transform duration-200 ease-(--ease-out)",
    drag: "",
    jump: "",
  }[mode];
  const start = Math.min(pos, outlook.length - 1);

  return (
    <section aria-labelledby="four-weeks" inert={pending}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 id="four-weeks" className="text-lg font-bold">
            {t("lineTitle")}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-deck-muted">
            <MoveHorizontal className="size-4 shrink-0" aria-hidden="true" />
            {t("lineHint")}
          </p>
        </div>
        {/* Right-aligned and tabular, so the reading changes in place. */}
        <p
          // Phones: two rows of their own, so nothing wraps while the window moves.
          className={`grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 sm:flex sm:w-auto sm:justify-end sm:gap-x-4 ${pending ? "invisible" : ""}`}
          aria-hidden="true"
          data-testid="readout"
        >
          <span
            className="flex items-center gap-1.5 rounded-full bg-deck/60 px-3 py-1.5 text-sm font-semibold whitespace-nowrap max-sm:order-last max-sm:col-span-2 max-sm:justify-self-start"
            style={{ color: ink[m.status] }}
          >
            <Icon className="size-4 shrink-0" />
            {spare(day)}
          </span>
          <span className="whitespace-nowrap text-deck-muted tabular-nums max-sm:order-2 max-sm:text-sm">
            {dates(day)}
          </span>
          <span className="text-xl font-extrabold tracking-tight whitespace-nowrap tabular-nums max-sm:order-1 sm:min-w-[9.5rem] sm:text-right sm:text-2xl">
            {used(day)}
          </span>
        </p>
      </div>

      <div
        ref={area}
        role="slider"
        tabIndex={0}
        aria-label={t("lensLabel")}
        aria-valuemin={0}
        aria-valuemax={outlook.length - 1}
        aria-valuenow={at}
        aria-valuetext={t("lensValue", { range: dates(day), used: used(day), spare: spare(day) })}
        className="relative mt-4 cursor-grab touch-pan-y rounded-2xl select-none focus-visible:outline-white active:cursor-grabbing"
        onKeyDown={(e) => {
          const by = {
            ArrowLeft: -1,
            ArrowDown: -1,
            ArrowRight: 1,
            ArrowUp: 1,
            PageDown: -7,
            PageUp: 7,
            Home: -outlook.length,
            End: outlook.length,
          }[e.key];
          if (by === undefined) return;
          e.preventDefault();
          step(by);
        }}
        onPointerDown={(e) => {
          if (pointer.current !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
          pointer.current = e.pointerId;
          origin.current = at;
          e.currentTarget.setPointerCapture(e.pointerId);
          // A finger may only be here to scroll the page: wait until it moves sideways.
          if (e.pointerType !== "touch") follow(e.clientX, "glide");
        }}
        onPointerMove={(e) => {
          if (pointer.current !== e.pointerId) return;
          follow(e.clientX, "drag");
        }}
        onPointerUp={(e) => {
          if (pointer.current !== e.pointerId) return;
          pointer.current = null;
          follow(e.clientX, "glide", true);
        }}
        onPointerCancel={(e) => {
          if (pointer.current !== e.pointerId) return;
          pointer.current = null;
          move("glide", origin.current);
        }}
      >
        <Load outlook={outlook} columns={columns} limit={t("limitLine")} pending={pending} />
        <Days outlook={outlook} columns={columns} shifts={shifts} jobs={jobs} minute={minute} />
        {/* The point on the line that these 7 days add up to. */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 z-10 h-16 sm:h-24 ${pending ? "hidden" : ""} ${motion}`}
          style={{ width: `${100 / columns}%`, transform: `translateX(${(start + PAST) * 100}%)` }}
        >
          <span
            className={`absolute inset-0 ${motion}`}
            style={{ transform: `translateY(${(1 - level(day)) * 100}%)` }}
          >
            <span
              className="absolute top-0 left-1/2 size-3 -translate-1/2 rounded-full border-2 border-deck bg-white"
              style={{ boxShadow: `0 0 0 2px ${ink[day.window.status]}` }}
            />
          </span>
        </span>
        <div
          aria-hidden="true"
          className={`${pending ? "hidden" : ""} pointer-events-none absolute -top-1.5 bottom-7 left-0 rounded-2xl border-2 bg-white/[0.07] shadow-[0_0_0_1px_rgb(5_9_22/0.5),0_12px_40px_-8px_rgb(0_0_0/0.55),inset_0_1px_0_rgb(255_255_255/0.35)] ${motion}`}
          style={{
            width: `${(SPAN / columns) * 100}%`,
            transform: `translateX(${(start / SPAN) * 100}%)`,
            borderColor: m.status === "ok" ? "rgb(255 255 255 / 0.9)" : ink[m.status],
          }}
        >
          <span
            className="absolute right-0 bottom-0 left-0 h-1/4 rounded-b-2xl opacity-15"
            style={{
              background: `linear-gradient(to top, ${ink[m.status]}, transparent)`,
            }}
          />
        </div>
      </div>

      <ul className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-3">
        {weeks.map((d, w) => {
          const x = stationMeter(d);
          const week = weekOf(outlook, w);
          const i = outlook.indexOf(d);
          const daily = x.rule === "vacation_daily_cap" && x.date;
          const WeekIcon = Icons[x.status];
          return (
            <li key={d.date} className="min-w-0">
              <Link
                href={{
                  pathname: "/calendar",
                  // Only a week that needs it opens as one to fix.
                  query: {
                    date: x.date ?? d.windowStart,
                    ...(x.status === "ok" ? {} : { fix: d.date }),
                  },
                }}
                aria-label={
                  daily && x.status === "over"
                    ? t("dailyOver", {
                        date: dates(d),
                        cap: f.duration(x.capMinutes),
                        time: f.duration(x.remainingMinutes),
                      })
                    : t("weekLink", {
                        status: signal(x.status),
                        week: f.rangeShort(week.from, week.to),
                        range: dates(d),
                        used: used(d),
                        spare: spare(d),
                      })
                }
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse") return;
                  move("glide", i);
                }}
                onFocus={() => {
                  move("jump", i);
                }}
                className={`flex h-full min-h-[76px] flex-col justify-between gap-1 rounded-2xl px-2.5 py-2.5 transition-[background-color,transform] duration-150 ease-(--ease-out) focus-visible:outline-white active:scale-[0.98] sm:flex-row sm:items-center sm:px-4 ${
                  i === at ? "bg-deck/70 ring-2 ring-white/75" : "bg-deck-fill hover:bg-deck/60"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-xs leading-tight font-semibold sm:text-sm">
                    {f.rangeShort(week.from, week.to)}
                  </span>
                  <span
                    className={`mt-0.5 block text-lg leading-tight font-extrabold tabular-nums sm:text-xl ${pending ? "invisible" : ""}`}
                  >
                    {x.usedMinutes ? (
                      f.duration(x.usedMinutes)
                    ) : (
                      <>
                        {/* Phones: as short as every other figure, so it never wraps. */}
                        <span className="sm:hidden">{f.duration(0)}</span>
                        <span className="max-sm:hidden">{t("weekNone")}</span>
                      </>
                    )}
                  </span>
                  {/* The 7 days the figure is about: rarely the same as the week. */}
                  <span
                    className={`block text-xs leading-snug text-deck-muted max-lg:hidden ${pending ? "invisible" : ""}`}
                  >
                    {x.usedMinutes ? t("weekFullest", { range: dates(d) }) : "\u00a0"}
                  </span>
                </span>
                <span
                  className={`flex items-center gap-1 text-xs font-semibold sm:text-sm ${pending ? "invisible" : ""}`}
                  style={{ color: ink[x.status] }}
                >
                  <WeekIcon className="size-3.5 shrink-0 sm:size-4" aria-hidden="true" />
                  {signal(x.status)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const CHART = 100;
const y = (v: number) => Math.round((1 - v) * CHART * 100) / 100;

/** How full the 7 days ending each day are, against their limit. */
const Load = memo(function Load({
  outlook,
  columns,
  limit,
  pending,
}: {
  outlook: OutlookDay[];
  columns: number;
  limit: string;
  pending: boolean;
}) {
  const points = outlook.map((d, i) => [i + PAST + 0.5, y(level(d))] as const);
  const line = points.map(([px, py]) => `${px} ${py}`).join(" L ");
  const area = `M ${points[0]![0]} ${CHART} L ${line} L ${points.at(-1)![0]} ${CHART} Z`;
  return (
    <div className="relative h-16 sm:h-24" aria-hidden="true">
      <svg
        viewBox={`0 0 ${columns} ${CHART}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
      >
        <defs>
          <linearGradient id="load-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="white" stopOpacity="0.28" />
            <stop offset="1" stopColor="white" stopOpacity="0.02" />
          </linearGradient>
          <clipPath id="load-over">
            <rect x="0" y="-20" width={columns} height={y(LIMIT_AT) + 20} />
          </clipPath>
        </defs>
        {pending ? null : (
          <>
            <path d={area} fill="url(#load-fill)" />
            {/* Whatever rises above the limit is filled in, so it can't be missed. */}
            <path d={area} clipPath="url(#load-over)" fill={ink.over} fillOpacity="0.55" />
          </>
        )}
        <line
          x1={0}
          x2={columns}
          y1={y(LIMIT_AT)}
          y2={y(LIMIT_AT)}
          stroke="white"
          strokeOpacity="0.55"
          strokeWidth="1"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
        {(pending ? [] : points.slice(1)).map(([px, py], i) => (
          <path
            key={px}
            d={`M ${points[i]![0]} ${points[i]![1]} L ${px} ${py}`}
            stroke={ink[outlook[i + 1]!.window.status]}
            strokeWidth="2.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <span
        className="absolute left-0 text-xs font-medium text-deck-muted"
        style={{ bottom: `calc(${LIMIT_AT * 100}% + 3px)` }}
      >
        {limit}
      </span>
    </div>
  );
});

/** The days as strips of sky, midnight at the top, with the shifts in them. */
const Days = memo(function Days({
  outlook,
  columns,
  shifts,
  jobs,
  minute,
}: {
  outlook: OutlookDay[];
  columns: number;
  shifts?: Shift[];
  jobs: Job[];
  minute: number;
}) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const color = (id: string) => glow(jobs.find((j) => j.id === id)?.color);
  return (
    <div
      aria-hidden="true"
      className="relative grid"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {/* The hours of every strip, in the gutter where there is one. */}
      <span className="absolute top-1.5 right-full mr-1 hidden h-32 w-5 text-right text-[11px] text-deck-muted tabular-nums lg:block">
        {[0, 12, 24].map((h) => (
          <span
            key={h}
            className={`absolute right-0 leading-none ${h === 12 ? "-translate-y-1/2" : h === 24 ? "-translate-y-full" : ""}`}
            style={{ top: pct(h * 60) }}
          >
            {t("stripHour", { h })}
          </span>
        ))}
      </span>
      {Array.from({ length: columns }, (_, c) => {
        const date = columnDate(outlook, c);
        const today = c === PAST;
        const past = c < PAST;
        const n = Number(date.slice(8));
        const monday = weekday(date) === 1;
        const kind = outlook[c - PAST]?.kind;
        return (
          <div key={date} className="min-w-0 px-px sm:px-[3px]">
            <div
              className={`relative mt-1.5 h-24 overflow-hidden rounded-full sm:h-32 ${past ? "opacity-60" : ""} ${
                today ? "ring-1 ring-white/80" : ""
              }`}
              style={{ background: "var(--strip-y)" }}
            >
              {kind === "vacation" ? <span className="hatch-sky absolute inset-0" /> : null}
              {shifts
                ? segmentsOn(shifts, date).map((s) => (
                    <span
                      key={s.shift.id + s.from}
                      className="absolute inset-x-[10%] rounded-[4px] sm:rounded-md"
                      style={{
                        top: pct(s.from),
                        height: pct(s.to - s.from),
                        background: color(s.shift.jobId),
                        boxShadow: `0 0 12px 0 color-mix(in srgb, ${color(s.shift.jobId)} 60%, transparent)`,
                      }}
                    />
                  ))
                : null}
              {today ? (
                <span
                  className="absolute inset-x-0 h-0.5 -translate-y-1/2 bg-white"
                  style={{ top: pct(minute) }}
                />
              ) : null}
            </div>
            {/* Over the window, so its shadow never dims a date. */}
            <div className="relative z-10 h-7">
              <span
                className={`absolute top-1.5 left-1/2 -translate-x-1/2 text-xs whitespace-nowrap tabular-nums ${
                  today
                    ? "font-bold text-white"
                    : `text-white ${monday || n === 1 ? "" : "max-xl:hidden"} ${c > PAST - 3 && c < PAST + 4 ? "max-xl:hidden" : ""} ${c > columns - 3 ? "max-sm:hidden" : ""}`
                }`}
              >
                {today ? t("trackToday") : n === 1 ? f.date(date, "short") : n}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
});
