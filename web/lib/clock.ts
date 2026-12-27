"use client";

import { useMemo, useSyncExternalStore } from "react";

import type { DateString } from "./api";
import { parseDate } from "./dates";
import { minuteOf } from "./track";

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** One timer for the whole app, firing just after each minute turns. */
function schedule() {
  timer = setTimeout(
    () => {
      for (const l of listeners) l();
      if (listeners.size) schedule();
    },
    60_050 - (Date.now() % 60_000),
  );
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) schedule();
  // A sleeping tab misses its timer: catch up as soon as it is seen again.
  const wake = () => !document.hidden && fn();
  document.addEventListener("visibilitychange", wake);
  return () => {
    listeners.delete(fn);
    document.removeEventListener("visibilitychange", wake);
    if (!listeners.size) clearTimeout(timer);
  };
}

const thisMinute = () => Math.floor(Date.now() / 60_000);

export type Clock = {
  /** Milliseconds, at the start of this minute. */
  now: number;
  /** Minutes since midnight in the time zone. */
  minute: number;
  /** "HH:MM", 24-hour. */
  time: string;
};

/** The time in a zone, updated once a minute. */
export function useClock(timeZone: string): Clock {
  const m = useSyncExternalStore(subscribe, thisMinute, () => 0);
  return useMemo(() => clockAt(m * 60_000, timeZone), [m, timeZone]);
}

export function clockAt(now: number, timeZone: string): Clock {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return { now, time, minute: Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) };
}

/** A zone's distance from UTC at an instant, in ms. */
function offsetAt(instant: number, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(instant)
      .map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  const wall = Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(instant / 1000) * 1000;
}

/**
 * What the clock shows some real minutes after a time on a date, as minutes
 * from that date's midnight (so 25:00 is 1500). The same as adding, except on
 * a night the clocks change.
 */
export function clockAfter(
  date: DateString,
  start: string,
  minutes: number,
  timeZone: string,
): number {
  const midnight = parseDate(date).getTime();
  const wall = midnight + minuteOf(start) * 60_000;
  let begin = wall - offsetAt(wall, timeZone);
  begin = wall - offsetAt(begin, timeZone);
  const end = begin + minutes * 60_000;
  return Math.round((end + offsetAt(end, timeZone) - midnight) / 60_000);
}
