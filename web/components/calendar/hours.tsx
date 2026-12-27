"use client";

import { Moon, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";

import {
  isPending,
  jobOf,
  useDay,
  useShiftText,
  type CalendarData,
} from "@/components/calendar/shared";
import { useSheets } from "@/components/sheets";
import { minuteAt, slotAt, slotBetween, timeAt, type Slot } from "@/lib/calendar";
import { pct, type Segment } from "@/lib/track";

const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];
const STEP = 30;

/** The sky from midnight (top) to midnight (bottom). */
export const daySky = { background: "linear-gradient(to bottom, var(--day-stops))" };

/** Hours down the side of a day, with the time now. */
export function HourAxis({ minute, className = "" }: { minute?: number; className?: string }) {
  const t = useTranslations("Calendar");
  return (
    <div
      aria-hidden="true"
      className={`relative text-xs text-muted tabular-nums select-none ${className}`}
    >
      {TICKS.map((h) => {
        // The clock takes the place of an hour it would sit on top of.
        const covered = minute !== undefined && Math.abs(h * 60 - minute) < (h % 24 ? 55 : 80);
        return (
          <span
            key={h}
            className={`absolute right-2 leading-none ${h === 0 ? "" : h === 24 ? "-translate-y-full" : "-translate-y-1/2"} ${covered ? "opacity-0" : ""}`}
            style={{ top: pct(h * 60) }}
          >
            {t("hourTick", { h: String(h).padStart(2, "0") })}
          </span>
        );
      })}
      {minute !== undefined ? (
        <span
          className="absolute right-1 z-10 -translate-y-1/2 rounded-md bg-foreground px-1 py-0.5 leading-none font-semibold text-background"
          style={{ top: pct(Math.min(1428, Math.max(12, minute))) }}
        >
          {timeAt(minute)}
        </span>
      ) : null}
    </div>
  );
}

/**
 * One day from midnight to midnight: shifts as blocks as long as they last,
 * the time now, and empty time that adds a shift where you click it or drag
 * over it. (By keyboard, every day has an "Add a shift" button.)
 */
export function DayHours({
  date,
  data,
  hint = false,
  className = "",
}: {
  date: string;
  data: CalendarData;
  /** Say, on an empty day, that the hours can be clicked. */
  hint?: boolean;
  className?: string;
}) {
  const t = useTranslations("Calendar");
  const sheets = useSheets();
  const { day, segments } = useDay(date, data);
  const [ghost, setGhost] = useState<Slot | null>(null);
  const drag = useRef<{ from: number; moved: boolean } | null>(null);
  const dragged = useRef(false);

  const at = (e: MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return minuteAt(e.clientY - box.top, box.height, STEP);
  };
  const add = (slot: Slot) => {
    setGhost(null);
    sheets.openShift({ prefill: { date, start: timeAt(slot.from), end: timeAt(slot.to) } });
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    dragged.current = false;
    // Fingers scroll the page; only a mouse or pen draws a shift.
    if (e.pointerType === "touch" || e.button !== 0) return;
    const from = at(e);
    if (!slotAt(from, segments, STEP)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { from, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === "touch") return;
    const minute = at(e);
    const d = drag.current;
    if (d && (d.moved || minute !== d.from)) {
      d.moved = true;
      setGhost(slotBetween(d.from, minute, segments, STEP));
    } else if (!d) {
      setGhost((g) => (g?.from === minute ? g : slotAt(minute, segments, STEP)));
    }
  };
  const onPointerUp = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    dragged.current = true; // the click that follows is part of the drag
    add(slotBetween(d.from, at(e), segments, STEP));
  };
  const onClick = (e: MouseEvent<HTMLElement>) => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    const slot = slotAt(at(e), segments, STEP);
    if (slot) add(slot);
  };

  const past = date < data.today ? 1440 : date === data.today ? data.minute : 0;
  return (
    <div className={`relative select-none ${className}`}>
      {day?.kind === "vacation" ? <span className="hatch absolute inset-0" /> : null}
      {/* Time that has gone by is a little dimmer. */}
      {past ? (
        <span
          className="absolute inset-x-0 top-0 bg-background/45 dark:bg-background/40"
          style={{ height: pct(past) }}
        />
      ) : null}
      <div
        role="presentation"
        className="absolute inset-0 cursor-cell touch-pan-y"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setGhost(null);
        }}
        onPointerLeave={() => {
          if (!drag.current) setGhost(null);
        }}
        onClick={onClick}
      >
        {hint && data.byDate && !segments.length && !ghost ? (
          <span className="pointer-events-none absolute inset-x-3 top-[56%] text-center text-sm text-foreground/75">
            {t("slotHint")}
          </span>
        ) : null}
        {ghost ? (
          <span
            className="pointer-events-none absolute inset-x-1 flex items-start gap-1 overflow-hidden rounded-xl bg-foreground/85 px-2 py-1 text-xs font-semibold whitespace-nowrap text-background tabular-nums"
            style={{ top: pct(ghost.from), height: pct(ghost.to - ghost.from) }}
          >
            <Plus className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {timeAt(ghost.from)}
              <span className="block opacity-75">{timeAt(ghost.to)}</span>
            </span>
          </span>
        ) : null}
      </div>
      {/* The time now runs behind the shifts, so it never crosses out a name. */}
      {date === data.today ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 bg-foreground"
          style={{ top: pct(data.minute) }}
        />
      ) : null}
      {segments.map((s) => (
        <Block key={s.shift.id + s.from} segment={s} data={data} />
      ))}
      {date === data.today ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 z-10 size-2.5 -translate-x-1/3 -translate-y-1/2 rounded-full bg-foreground"
          style={{ top: pct(data.minute) }}
        />
      ) : null}
    </div>
  );
}

/** A shift, as long as it lasts. Its words fit themselves to its height. */
function Block({ segment, data }: { segment: Segment; data: CalendarData }) {
  const sheets = useSheets();
  const text = useShiftText(segment, data);
  const { shift, continued, continues } = segment;
  const color = jobOf(data.jobs, segment)?.color ?? "var(--muted)";
  const pending = isPending(shift);
  const night = continued || continues;
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={text.label}
      onClick={() => sheets.openShift({ shift })}
      // The block is drawn as long as the shift. What you can press never gets
      // smaller than a fingertip.
      className={`group absolute inset-x-1 min-h-5 rounded-xl text-left text-white transition-transform duration-150 ease-(--ease-out) before:absolute before:inset-x-0 before:top-1/2 before:h-full before:min-h-11 before:-translate-y-1/2 focus-visible:z-20 active:scale-[0.98] disabled:opacity-60`}
      style={{ top: pct(segment.from), height: pct(segment.to - segment.from) }}
    >
      <span
        className={`[container-type:size] relative block size-full overflow-hidden shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_16px_-10px_rgb(11_16_36/0.5)] transition-[filter] duration-150 forced-color-adjust-none dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_0_28px_-6px_var(--glow)] [@media(hover:hover)]:group-hover:brightness-110 ${
          continued ? "rounded-b-xl" : continues ? "rounded-t-xl" : "rounded-xl"
        }`}
        style={{ background: color, "--glow": color } as CSSProperties}
      >
        <span className="flex h-full flex-col px-1.5 leading-[1.15] lg:px-2 [@container(min-height:48px)]:py-1.5">
          <span className="flex min-w-0 items-center gap-1.5 text-sm">
            {night ? <Moon className="size-3 shrink-0" /> : null}
            <span className="min-w-0 truncate font-semibold">{text.job}</span>
            <span className="min-w-0 flex-1 truncate text-xs tabular-nums [@container(min-height:36px)]:hidden">
              {text.timeShort}
            </span>
          </span>
          <span className="hidden truncate text-xs tabular-nums [@container(min-height:36px)]:block">
            {text.timeShort}
          </span>
          {text.branch ? (
            <span className="hidden truncate text-xs [@container(min-height:64px)]:block">
              {text.branch}
            </span>
          ) : null}
          {text.hours ? (
            <span className="mt-auto hidden truncate text-xs font-semibold tabular-nums [@container(min-height:84px)]:block">
              {text.hours}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
