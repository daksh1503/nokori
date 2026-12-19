"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Link } from "@/i18n/navigation";
import type { DayStatus, Job, Meter, Shift } from "@/lib/api";
import { arcLength, arcPath, hourOf, polar, shiftSpans, WEEK_HOURS } from "@/lib/dial";
import { useFormat } from "@/lib/format";

/*
 * This week as a clock face (SPEC §9.2): the next 7 days around a dial,
 * today starting at the top, every shift an arc at its real time in its
 * job's colour, a dot at the current time, and in the middle the 7 days'
 * total against the limit as the rules engine reported it. The drawing is
 * aria-hidden; the day links around it and the list below carry the facts.
 */

const C = 160; // centre of the 320 × 320 drawing
const R = 100; // the ring of shifts
const W = 18; // its width
const M = 70; // the inner meter ring
const MC = 2 * Math.PI * M;

const TONE = {
  ok: "var(--accent)",
  caution: "var(--caution-mark)",
  over: "var(--over)",
} as const;

function hourNow(timeZone: string): number {
  const t = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return hourOf(t);
}

export function WeekDial({
  days,
  shifts,
  jobs,
  meter,
  timeZone,
  animate,
}: {
  days: DayStatus[];
  shifts?: Shift[];
  jobs: Job[];
  /** The 7-day window starting today, from the API. */
  meter: Meter | null;
  timeZone: string;
  animate: boolean;
}) {
  const t = useTranslations("Dashboard");
  const ts = useTranslations("Status");
  const f = useFormat();
  const [now] = useState(() => hourNow(timeZone));
  const from = days[0]?.date;
  if (!from) return null;

  const spans = shiftSpans(shifts ?? [], from);
  const color = (id: string) => jobs.find((j) => j.id === id)?.color ?? "var(--muted)";
  const used = meter ? Math.min(1, Math.max(0, meter.usedMinutes / meter.capMinutes)) : 0;
  const buffer = meter ? meter.remainingMinutes - meter.bufferLeftMinutes : 0;
  const bufferAt = meter && meter.capMinutes > 0 ? 1 - buffer / meter.capMinutes : null;
  const note = !meter
    ? ""
    : meter.status === "over"
      ? t("lineOver", { time: f.duration(-meter.remainingMinutes) })
      : meter.status === "caution"
        ? t("dialCaution", { time: f.duration(meter.remainingMinutes) })
        : t("lineSpare", { time: f.duration(meter.remainingMinutes) });
  const draw = animate ? "animate-[dial-draw_900ms_cubic-bezier(0.23,1,0.32,1)_both]" : "";

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[340px]">
      <svg viewBox="0 0 320 320" className="absolute inset-0 size-full" aria-hidden="true">
        {/* Track, and the part of today that has passed. */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--surface)" strokeWidth={W} />
        <path d={arcPath(C, C, R, 0, now)} fill="none" stroke="var(--rule)" strokeWidth={W} />

        {/* Shifts at their real times. */}
        <g className="dark:brightness-125">
          {spans.map((s) => {
            const len = arcLength(R, s.start, s.end);
            const c = color(s.jobId);
            return (
              <path
                key={s.id}
                d={arcPath(C, C, R, s.start, s.end)}
                fill="none"
                stroke={c}
                strokeWidth={W}
                className={draw}
                style={{
                  strokeDasharray: len,
                  ["--len" as string]: `${len}`,
                  animationDelay: `${200 + (s.start / WEEK_HOURS) * 700}ms`,
                  filter: `drop-shadow(0 0 5px color-mix(in srgb, ${c} 45%, transparent))`,
                }}
              />
            );
          })}
        </g>

        {/* Midnights cut the ring into days; dots mark 6:00, noon and 18:00. */}
        {Array.from({ length: 7 }, (_, i) => {
          const [x1, y1] = polar(C, C, R - W / 2 - 3, i * 24);
          const [x2, y2] = polar(C, C, R + W / 2 + 3, i * 24);
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="var(--card)"
              strokeWidth={i === 0 ? 4 : 3}
            />
          );
        })}
        {Array.from({ length: 7 }, (_, i) =>
          [6, 12, 18].map((h) => {
            const [x, y] = polar(C, C, R - W / 2 - 7, i * 24 + h);
            return (
              <circle
                key={`${i}-${h}`}
                cx={x}
                cy={y}
                r={h === 12 ? 1.8 : 1.1}
                fill="var(--muted)"
                opacity="0.55"
              />
            );
          }),
        )}

        {/* The 7 days against the limit. */}
        <circle cx={C} cy={C} r={M} fill="none" stroke="var(--surface)" strokeWidth="9" />
        {meter && used > 0 ? (
          <circle
            cx={C}
            cy={C}
            r={M}
            fill="none"
            stroke={TONE[meter.status]}
            strokeWidth="9"
            strokeLinecap="round"
            transform={`rotate(-90 ${C} ${C})`}
            className={draw}
            style={{
              strokeDasharray: `${MC * used} ${MC}`,
              ["--len" as string]: `${MC * used}`,
              animationDelay: "350ms",
            }}
          />
        ) : null}
        {bufferAt !== null && bufferAt > 0 && bufferAt < 1 ? (
          <line
            x1={C}
            y1={C - M - 8}
            x2={C}
            y2={C - M + 8}
            stroke="var(--caution-mark)"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform={`rotate(${bufferAt * 360} ${C} ${C})`}
          />
        ) : null}

        {/* Now. */}
        <g
          className={
            animate ? "animate-[dial-now_1200ms_cubic-bezier(0.23,1,0.32,1)_200ms_both]" : ""
          }
          style={{
            transformOrigin: `${C}px ${C}px`,
            transform: `rotate(${(now / WEEK_HOURS) * 360}deg)`,
          }}
        >
          <circle
            cx={C}
            cy={C - R}
            r="8.5"
            fill="var(--foreground)"
            stroke="var(--card)"
            strokeWidth="3.5"
          />
        </g>
      </svg>

      {/* The total in the middle. */}
      {meter ? (
        <div className="absolute inset-0 grid place-items-center">
          <p className="max-w-[38%] text-center leading-tight">
            <span className="block text-[26px] font-extrabold tracking-tight tabular-nums">
              {f.duration(meter.usedMinutes)}
            </span>
            <span className="block text-xs text-muted">
              {t("dialOf", { cap: f.duration(meter.capMinutes) })}
            </span>
            <span
              className={`mt-1 block text-xs font-semibold ${
                meter.status === "over"
                  ? "text-over"
                  : meter.status === "caution"
                    ? "text-caution"
                    : "text-accent-strong"
              }`}
            >
              {note}
            </span>
          </p>
        </div>
      ) : null}

      {/* A link for each day, around the dial. */}
      <ol>
        {days.map((d, i) => {
          const a = (((i + 0.5) / 7) * 360 - 90) * (Math.PI / 180);
          return (
            <li
              key={d.date}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${50 + 41.5 * Math.cos(a)}%`, top: `${50 + 41.5 * Math.sin(a)}%` }}
            >
              <Link
                href={{ pathname: "/calendar", query: { date: d.date, view: "week" } }}
                className="flex min-h-11 min-w-11 flex-col items-center justify-center rounded-xl px-1 leading-tight hover:bg-surface"
              >
                <span
                  className={`text-[11px] ${i === 0 ? "font-bold text-foreground" : "text-muted"}`}
                >
                  {i === 0 ? t("weekToday") : f.date(d.date, "weekdayShort")}
                </span>
                <span className="text-xs font-bold tabular-nums">
                  {d.minutes ? f.duration(d.minutes) : t("routeFree")}
                </span>
                <span className="sr-only">
                  {t("routeDayDetail", { date: f.date(d.date, "long"), status: ts(d.status) })}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
