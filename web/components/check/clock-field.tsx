"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { describedBy } from "@/components/ui/field";
import type { TimeString } from "@/lib/api";
import { isValidTime } from "@/lib/dates";
import { useMovement } from "@/lib/movement";
import { clockPic } from "@/lib/pixel/shop";
import { finishTime, readTime, stepTime } from "@/lib/time-entry";

/**
 * A time with its clock: typed as text, or turned by half an hour with the keys
 * below the clock. While the text is not a complete time, the value is "".
 */
export function ClockField({
  label,
  value,
  onChange,
  start,
}: {
  label: string;
  value: TimeString;
  onChange: (time: TimeString) => void;
  /** Where the keys start when the field is empty. */
  start?: TimeString;
}) {
  const t = useTranslations("When");
  const id = useId();
  // Text that is not a time yet; null while the field shows the value.
  const [draft, setDraft] = useState<string | null>(null);
  const [isLeft, setIsLeft] = useState(false);
  /** The time that the text in the field stands for. Another one came from outside, and wins. */
  const [meant, setMeant] = useState(value);
  if (value !== meant) {
    setMeant(value);
    setDraft(null);
  }
  const write = (time: TimeString) => {
    setMeant(time);
    if (time !== value) onChange(time);
  };
  const step = (by: 1 | -1) => {
    setDraft(null);
    write(stepTime(value, by, start));
  };
  /** Reads "9" as 09:00 when the student is done with the field. */
  const finish = () => {
    if (draft === null) return;
    const time = finishTime(draft);
    setIsLeft(true);
    if (!time) return;
    setDraft(null);
    write(time);
  };
  const problem = isLeft && draft?.trim() ? t("timeError") : undefined;
  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-start justify-between gap-1">
        <label htmlFor={id} className="min-w-0 pt-1 text-tight font-bold">
          {label}
        </label>
        <Clock time={value} />
      </div>
      <div className="flex items-center">
        <button
          type="button"
          className="btn w-12 shrink-0 !px-0 max-[11em]:w-11"
          aria-label={t("earlier", { label })}
          onClick={() => step(-1)}
        >
          <PixelIcon name="minus" />
        </button>
        <input
          id={id}
          className="field min-w-0 flex-1 !px-0 text-center text-lead font-bold"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          value={draft ?? value}
          aria-invalid={problem ? true : undefined}
          aria-describedby={describedBy(id, undefined, problem)}
          onChange={(e) => {
            const time = readTime(e.target.value);
            setIsLeft(false);
            setDraft(time ? null : e.target.value);
            write(time);
          }}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft !== null) {
              e.preventDefault(); // finishes the time; it does not save the form
              finish();
            }
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            step(e.key === "ArrowUp" ? 1 : -1);
          }}
        />
        <button
          type="button"
          className="btn w-12 shrink-0 !px-0 max-[11em]:w-11"
          aria-label={t("later", { label })}
          onClick={() => step(1)}
        >
          <PixelIcon name="plus" />
        </button>
      </div>
      {problem ? (
        <p id={`${id}-error`} role="alert" className="text-tight font-bold text-status-over">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

const EVENING = 18 * 60;
const MORNING = 6 * 60;

/** The clock face: cream by day, navy after dark. Its hands turn to a new time. */
function Clock({ time }: { time: TimeString }) {
  const isComplete = isValidTime(time);
  const minute = isComplete ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : 0;
  const shown = useTurning(minute);
  const isDark = minute >= EVENING || minute < MORNING;
  const pic = useMemo(() => {
    const face = clockPic(shown, isDark);
    return () => face;
  }, [shown, isDark]);
  return <Sprite pic={pic} lit className={isComplete ? "" : "invisible"} />;
}

const TURN_MS = 130;
const HALF_DAY = 12 * 60;

/** The minute the hands show on their way to `to`, by the shorter way round. */
function useTurning(to: number): number {
  const { moving } = useMovement();
  const [shown, setShown] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    if (!moving) return;
    const begin = from.current;
    let way = to - begin;
    if (way > HALF_DAY) way -= 2 * HALF_DAY;
    if (way < -HALF_DAY) way += 2 * HALF_DAY;
    if (!way) return;
    const since = performance.now();
    let frame = requestAnimationFrame(function turn() {
      const part = Math.min(1, (performance.now() - since) / TURN_MS);
      from.current = part === 1 ? to : begin + way * part;
      setShown(from.current);
      if (part < 1) frame = requestAnimationFrame(turn);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, moving]);
  return moving ? shown : to;
}
