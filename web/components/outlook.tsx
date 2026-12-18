"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { statusText } from "@/components/status-pill";
import { Link } from "@/i18n/navigation";
import type { OutlookDay } from "@/lib/api";
import { weekday } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { barParts, chartMax, tightestIndex } from "@/lib/outlook";

const pct = (n: number) => `${n * 100}%`;

/**
 * The next 4 weeks at a glance: one bar per day, each the total of the 7 days
 * up to that day (the rules engine's window), drawn against the cap (a ruled
 * line) with the safety buffer as a highlighter band. Bars turn red only
 * where they cross the cap. Tap, drag or use the arrow keys to read a day.
 */
export function Outlook({ days, bufferMinutes }: { days: OutlookDay[]; bufferMinutes: number }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const [picked, setPicked] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const detailId = useId();
  if (days.length === 0) return null;

  const selected = picked ?? tightestIndex(days);
  const max = chartMax(days);
  const day = days[selected]!;
  const w = day.window;
  const lastCap = days[days.length - 1]!.window.capMinutes;

  const pickAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const i = Math.floor(((e.clientX - box.left) / box.width) * days.length);
    setPicked(Math.min(days.length - 1, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: 7,
      ArrowUp: -7,
    };
    let next: number | null = null;
    if (e.key in step) next = selected + step[e.key]!;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = days.length - 1;
    if (next === null) return;
    e.preventDefault();
    setPicked(Math.min(days.length - 1, Math.max(0, next)));
  };

  return (
    <div>
      <div
        ref={plot}
        role="group"
        tabIndex={0}
        aria-label={t("outlookChartLabel")}
        aria-describedby={detailId}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          pickAt(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons || e.pointerType === "mouse") pickAt(e);
        }}
        className="relative grid h-44 cursor-pointer touch-pan-y grid-cols-[repeat(28,minmax(0,1fr))] rounded-lg select-none sm:h-56"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {/* Ruled lines, like planner paper. */}
        {[0.25, 0.5, 0.75].map((y) => (
          <div
            key={y}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t border-rule"
            style={{ bottom: pct(y) }}
          />
        ))}
        {days.map((d, i) => {
          const m = d.window;
          const parts = barParts(m.usedMinutes, m.capMinutes, bufferMinutes);
          const bufferStart = Math.max(0, m.capMinutes - bufferMinutes);
          const isMonday = weekday(d.date) === 1;
          const isSelected = i === selected;
          return (
            <div
              key={d.date}
              aria-hidden="true"
              className={`relative h-full ${isMonday && i > 0 ? "border-l border-dashed border-border" : ""} ${
                isSelected ? "bg-surface" : ""
              } ${d.kind === "vacation" ? "hatch" : ""}`}
            >
              {/* The buffer band (highlighter) and the cap (ruled line). */}
              <div
                className="absolute inset-x-0 bg-highlight/70"
                style={{
                  bottom: pct(bufferStart / max),
                  height: pct((m.capMinutes - bufferStart) / max),
                }}
              />
              <div
                className="absolute inset-x-0 h-0.5 bg-foreground/75"
                style={{ bottom: pct(m.capMinutes / max) }}
              />
              {m.usedMinutes > 0 ? (
                <div
                  className="absolute inset-x-[18%] bottom-0 flex flex-col-reverse overflow-hidden rounded-t-[3px] transition-[height] duration-300 ease-out"
                  style={{ height: pct(Math.max(0, m.usedMinutes) / max) }}
                >
                  <div className="bg-accent" style={{ flexGrow: parts.under }} />
                  <div className="bg-caution-mark" style={{ flexGrow: parts.inBuffer }} />
                  <div className="bg-over" style={{ flexGrow: parts.over }} />
                </div>
              ) : null}
              {d.binding.rule === "vacation_daily_cap" && d.binding.status === "over" ? (
                <div
                  className="absolute inset-x-0 mx-auto size-1.5 rounded-full bg-over"
                  style={{ bottom: `calc(${pct(Math.max(0, m.usedMinutes) / max)} + 4px)` }}
                />
              ) : null}
              {isSelected ? (
                <div className="absolute inset-x-0 -bottom-1.5 mx-auto h-1 w-3/4 rounded-full bg-foreground" />
              ) : null}
            </div>
          );
        })}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 translate-y-[-4px] rounded bg-card/90 px-1 text-xs font-semibold"
          style={{ bottom: pct(lastCap / max) }}
        >
          {f.duration(lastCap)}
        </span>
      </div>

      {/* Day labels: today, then every Monday. */}
      <div
        aria-hidden="true"
        className="relative mt-3 grid h-5 text-xs text-muted"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d, i) => (
          <div key={d.date} className="relative">
            {i === 0 ? (
              <span className="absolute left-0 font-semibold whitespace-nowrap text-foreground">
                {t("outlookToday")}
              </span>
            ) : weekday(d.date) === 1 && i > 2 && i < days.length - 3 ? (
              <span className="absolute left-0 whitespace-nowrap">{f.date(d.date, "short")}</span>
            ) : null}
          </div>
        ))}
      </div>

      {/* The selected day, in words. */}
      <div
        id={detailId}
        aria-live="polite"
        className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-rule pt-4"
      >
        <div className="min-w-0">
          <p className="font-semibold">{t("dayTitle", { date: f.date(day.date, "weekday") })}</p>
          <p className="text-sm text-muted">{f.range(day.windowStart, day.date)}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tracking-tight tabular-nums">
            {t("dayUsed", { used: f.duration(w.usedMinutes), cap: f.duration(w.capMinutes) })}
          </p>
          <p className={`text-sm font-medium ${statusText[w.status]}`}>
            {w.status === "over" ? (
              t("dayOver", { time: f.duration(w.remainingMinutes) })
            ) : w.status === "caution" ? (
              <span className="highlighter text-foreground">
                {w.remainingMinutes === 0
                  ? t("atLimit")
                  : t("dayCaution", { time: f.duration(w.remainingMinutes) })}
              </span>
            ) : (
              t("dayOk", { time: f.duration(w.bufferLeftMinutes) })
            )}
          </p>
        </div>
      </div>
      {day.binding.rule === "vacation_daily_cap" &&
      day.binding.status !== "ok" &&
      day.binding.date ? (
        <p className={`mt-2 text-sm font-medium ${statusText[day.binding.status]}`}>
          {day.binding.status === "over"
            ? t("dailyOver", {
                date: f.date(day.binding.date, "weekday"),
                cap: f.duration(day.binding.capMinutes),
                time: f.duration(day.binding.remainingMinutes),
              })
            : t("dailyAt", {
                date: f.date(day.binding.date, "weekday"),
                cap: f.duration(day.binding.capMinutes),
              })}
        </p>
      ) : null}
      {w.status !== "ok" || day.binding.status !== "ok" ? (
        <Link
          href={{
            pathname: "/calendar",
            query: { date: day.binding.date ?? day.windowStart, view: "week" },
          }}
          className="mt-2 -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-accent-strong hover:underline"
        >
          {t("fixInCalendar")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/** What the outlook's colours mean (never colour alone: the day text says it too). */
export function OutlookKey({ capMinutes }: { capMinutes: number }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const item = "inline-flex items-center gap-2";
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
      <li className={item}>
        <span className="size-2.5 rounded-sm bg-accent" aria-hidden="true" />
        {t("keyUnder")}
      </li>
      <li className={item}>
        <span className="h-2.5 w-4 rounded-sm bg-highlight" aria-hidden="true" />
        {t("keyBuffer")}
      </li>
      <li className={item}>
        <span className="size-2.5 rounded-sm bg-over" aria-hidden="true" />
        {t("keyOver", { cap: f.duration(capMinutes) })}
      </li>
    </ul>
  );
}
