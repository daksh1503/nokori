"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type PointerEvent } from "react";

import type { Job } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { rgb, skyAt } from "@/lib/sky";
import type { Theme } from "@/lib/theme";
import { DAY, glow } from "@/lib/track";
import { useTheme } from "@/lib/use-theme";

import { along, dragSpan, shared, STRIP, type Grip, type Placed, type Span } from "./strip";

/** The sky from midnight to 08:00 the next morning, left to right. */
const skyStrip = (theme: Theme) =>
  `linear-gradient(to right, ${Array.from({ length: STRIP / 60 + 1 }, (_, h) => {
    const { mid, low } = skyAt(h * 60, theme);
    const lit = mid.map((v, i) => v * 0.72 + low[i]! * 0.28) as [number, number, number];
    return `${rgb(lit)} ${along(h * 60)}`;
  }).join(", ")})`;

/** A shift with no job yet is plain light. */
const PLAIN = "oklch(0.93 0.045 95)";

/** Where a longer shift would leave the safe zone, and where it breaks the law. */
export type Marks = { safe: number; legal: number };

/*
 * Textures, so trouble never rests on a colour a job might share: amber
 * stripes inside the safety buffer, red past the legal limit, and a dark
 * cross-cut where another shift already is.
 */
const TIGHT = "repeating-linear-gradient(135deg, #ffd166 0 5px, #c98a12 5px 8px)";
const OVER = "repeating-linear-gradient(135deg, #ff8578 0 5px, #b3261b 5px 8px)";
const CLASH =
  "repeating-linear-gradient(45deg, rgb(10 17 48 / 0.88) 0 4px, var(--deck-over) 4px 7px)";
/** Under a thin cap in the job's own colour. */
const tail = "absolute top-[7px] right-0 bottom-0";

/**
 * The day as a strip of sky with the shift glowing in it (SPEC §9.1). Drag
 * the block to move it, or an end to change the length; tap the sky to put
 * it there. Saved shifts show quietly behind. For pointers only: it is
 * hidden from assistive tech, which gets the Start and End fields.
 */
export function DayStrip({
  date,
  span,
  color,
  name,
  others,
  jobs,
  marks,
  onChange,
}: {
  date: string;
  /** Absent while the times are incomplete. */
  span?: Span;
  color?: string;
  name?: string;
  others: Placed[];
  jobs: Job[];
  marks?: Marks;
  onChange: (span: Span) => void;
}) {
  const t = useTranslations("Shift");
  const f = useFormat();
  const theme = useTheme();
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    grip?: Grip;
    x0: number;
    origin: Span;
    moved: boolean;
  }>(null);
  const [held, setHeld] = useState<Grip>();

  const light = color ? glow(color) : PLAIN;
  const at = (clientX: number) => {
    const box = area.current!.getBoundingClientRect();
    return ((clientX - box.left) / box.width) * STRIP;
  };
  const go = (next: Span) => {
    if (!span || next.from !== span.from || next.to !== span.to) onChange(next);
  };
  const release = () => {
    drag.current = null;
    setHeld(undefined);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current || !span || (e.pointerType === "mouse" && e.button !== 0)) return;
    const grip = (e.target as HTMLElement).closest<HTMLElement>("[data-grip]")?.dataset.grip;
    drag.current = {
      id: e.pointerId,
      grip: grip as Grip | undefined,
      x0: e.clientX,
      origin: span,
      moved: false,
    };
    setHeld(grip as Grip | undefined);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    // A few pixels of slack, so pressing a handle never changes a time.
    if (Math.abs(e.clientX - d.x0) > 3) d.moved = true;
    if (d.moved && d.grip) go(dragSpan(d.origin, d.grip, at(e.clientX) - at(d.x0)));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    release();
    if (!d.grip && !d.moved) {
      const middle = (d.origin.from + d.origin.to) / 2;
      go(dragSpan(d.origin, "move", at(e.clientX) - middle));
    }
  };
  /** The page took the gesture over to scroll: put the shift back. */
  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    release();
    go(d.origin);
  };

  const cut = span && { from: span.from, to: Math.min(span.to, STRIP) };
  const length = cut ? cut.to - cut.from : 0;
  /** A minute as a percentage of the block. */
  const inside = (m: number) =>
    `${Math.max(0, Math.min(100, ((m - (cut?.from ?? 0)) / (length || 1)) * 100))}%`;
  const clash = !!cut && others.some((o) => shared(cut, o));
  const knob = (grip: Grip) =>
    `h-8 w-2.5 rounded-full bg-white shadow-[0_1px_6px_rgb(4_8_23/0.55)] transition-transform duration-150 ease-(--ease-out) ${held === grip ? "scale-125" : ""}`;

  return (
    <div aria-hidden="true" className="select-none" data-testid="day-strip">
      <div
        ref={area}
        className={`relative h-16 touch-pan-y rounded-xl ${span ? "cursor-pointer" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <div
          className="absolute inset-0 overflow-hidden rounded-xl ring-1 ring-white/20 ring-inset"
          style={{ background: skyStrip(theme) }}
        >
          {[6, 12, 18, 30].map((h) => (
            <span
              key={h}
              className="absolute inset-y-0 w-px bg-white/14"
              style={{ left: along(h * 60) }}
            />
          ))}
          {/* The next morning belongs to another day: it steps back. */}
          <span
            className="absolute inset-y-0 right-0 border-l border-white/45 bg-[#040817]/45"
            style={{ left: along(DAY) }}
          />
          {others.map((o) => {
            const job = jobs.find((j) => j.id === o.shift.jobId);
            const c = glow(job?.color);
            return (
              <span
                key={o.shift.id}
                className="animate-fade @container absolute inset-y-2 overflow-hidden rounded-md border"
                style={{
                  left: along(o.from),
                  width: along(o.to - o.from),
                  borderColor: `color-mix(in oklab, ${c} 70%, transparent)`,
                  background: `color-mix(in oklab, ${c} 26%, transparent)`,
                }}
              >
                {cut && shared(cut, o) ? null : (
                  <span className="hidden truncate px-1.5 pt-0.5 text-xs leading-5 font-medium text-white @[48px]:block">
                    {job?.name}
                  </span>
                )}
              </span>
            );
          })}
          {/* How long this shift could safely be. */}
          {marks && cut && marks.safe > cut.to ? (
            <span
              className={`absolute inset-y-0 bg-deck-ok/12 ${marks.safe < STRIP ? "border-r-2 border-dashed border-deck-ok/90" : ""}`}
              style={{
                left: along(cut.to),
                width: along(Math.min(marks.safe, STRIP) - cut.to),
              }}
            />
          ) : null}
        </div>

        {cut ? (
          <div
            data-grip="move"
            data-testid="shift-block"
            className={`absolute inset-y-1 ${held === "move" ? "cursor-grabbing" : "cursor-grab"}`}
            style={{ left: along(cut.from), width: along(length) }}
          >
            <span
              className="absolute inset-0 rounded-lg transition-[opacity] duration-150"
              style={{ boxShadow: `0 0 26px 2px ${light}`, opacity: held ? 0.75 : 0.42 }}
            />
            <span
              className="@container absolute inset-0 overflow-hidden rounded-lg"
              style={{ background: light }}
            >
              {marks && marks.safe < cut.to ? (
                <span className={tail} style={{ left: inside(marks.safe), background: TIGHT }} />
              ) : null}
              {marks && marks.legal < cut.to ? (
                <span className={tail} style={{ left: inside(marks.legal), background: OVER }} />
              ) : null}
              {others.map((o) => {
                const both = shared(cut, o);
                return both ? (
                  <span
                    key={o.shift.id}
                    className="absolute top-[7px] bottom-0"
                    style={{
                      left: inside(both.from),
                      width: `calc(${inside(both.to)} - ${inside(both.from)})`,
                      background: CLASH,
                    }}
                  />
                ) : null;
              })}
              {name && !clash && !(marks && marks.safe < cut.to) ? (
                <span className="relative hidden h-full items-center truncate px-4 text-sm font-bold text-deck @[96px]:flex">
                  <span className="truncate">{name}</span>
                </span>
              ) : null}
            </span>
            {/* 44px targets that reach outwards, so a short shift stays draggable. */}
            <span
              data-grip="start"
              className="absolute -inset-y-1 flex w-11 cursor-ew-resize items-center justify-end"
              style={{ right: "calc(100% - min(12px, 30%))" }}
            >
              <span className={`mr-2 ${knob("start")}`} />
            </span>
            <span
              data-grip="end"
              className="absolute -inset-y-1 flex w-11 cursor-ew-resize items-center justify-start"
              style={{ left: "calc(100% - min(12px, 30%))" }}
            >
              <span className={`ml-2 ${knob("end")}`} />
            </span>
          </div>
        ) : null}
      </div>
      <div className="relative mt-1.5 h-4 text-xs leading-4 text-white tabular-nums">
        <span className="absolute left-0 font-semibold text-white">
          {f.date(date, "weekdayShort")}
        </span>
        {[6, 12, 18].map((h) => (
          <span key={h} className="absolute -translate-x-1/2" style={{ left: along(h * 60) }}>
            {t("hourTick", { h })}
          </span>
        ))}
        <span className="absolute pl-1 font-semibold text-white" style={{ left: along(DAY) }}>
          {f.date(addDays(date, 1), "weekdayShort")}
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: along(30 * 60) }}>
          {t("hourTick", { h: 6 })}
        </span>
      </div>
    </div>
  );
}
