"use client";

import { useTranslations } from "next-intl";
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { useSheets } from "@/components/sheets";
import { StatusWord } from "@/components/status-word";
import { SceneBox, useScene } from "@/components/town/scene";
import { useDoor } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import { Counting, ErrorState, StaleHours } from "@/components/ui/states";
import { useQuery } from "@/lib/query";
import type {
  CalendarDay,
  DateString,
  HoursLeft,
  Job,
  OutlookDay,
  OverStretch,
  Shift,
} from "@/lib/api";
import { addDays, daysBetween } from "@/lib/dates";
import { isWorked, noTimeRuns } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { shiftsKey } from "@/lib/shifts";
import { useFreshness } from "@/lib/use-slow-refresh";
import { useWords } from "@/lib/words";

import { DayPlate, TimeSign } from "./day-plot";
import { isPending, touches, type Days } from "./days";
import { HousesScene, PLATES_AT, housesFor, minuteOf, placeRooms, type Room } from "./houses-scene";
import { LetterChip, letterOf } from "./job-letter";
import { shortTime } from "./labels";
import { hoursIf } from "./use-days";
import { LettersOrKey } from "./map-key";
import { useCanFix } from "./overview-box";
import { useShiftTimes } from "./shift-slip";

const WINDOW = 7;
/** One status answer holds the 7 days that end on each of 28 days. */
const OUTLOOK = 28;
const PHONE = { unit: 2, width: 195, height: 250 };

/** The engine's figures for the 7 days from `from`, and the shifts in them. */
export function useSevenDays(from: DateString, today: DateString) {
  const end = addDays(from, WINDOW - 1);
  const anchor = addDays(today, Math.floor(daysBetween(today, end) / OUTLOOK) * OUTLOOK);
  const status = useQuery(`status:${anchor}`, (api) => api.status(anchor));
  // the first of these windows begins 6 days before; one more day for a night shift
  const [first, last] = [addDays(anchor, -WINDOW), addDays(anchor, OUTLOOK - 1)];
  const shifts = useQuery(shiftsKey(first, last), (api) => api.listShifts(first, last));
  const days = useQuery(`calendar:${first}:${last}`, (api) => api.calendar(first, last));
  const freshness = useFreshness([status, shifts, days]);
  const isKnown = freshness === "known";
  const window = isKnown
    ? status.data?.outlook.find((d) => d.date === end && d.windowStart === from)
    : undefined;
  return {
    window,
    freshness,
    over: (isKnown && status.data?.over) || [],
    shifts: shifts.data ?? [],
    days: days.data ? hoursIf(freshness, days.data).days : [],
    error: status.error ?? shifts.error ?? days.error,
    retry: () => {
      for (const q of [status, shifts, days]) if (q.error) q.refetch();
    },
  };
}

type SevenDays = ReturnType<typeof useSevenDays>;

/** Seven houses for 7 days in a row; their floors are the hours of the day. */
export function WeekHouses({
  from,
  seven,
  jobs,
  permit,
  today,
  now,
  onMove,
  onSelect,
}: {
  from: DateString;
  seven: SevenDays;
  jobs: Job[];
  permit: boolean;
  today: DateString;
  now: Date;
  onMove: (from: DateString) => void;
  onSelect: (date: DateString) => void;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const [picture] = useState(() => new HousesScene());
  const view = useRef<Parameters<HousesScene["draw"]>[1] | null>(null);
  const scene = useScene((frame) => {
    if (view.current) picture.draw(frame, view.current);
  }, "map");
  const grid = scene.grid ?? PHONE;
  const houses = useMemo(() => housesFor(grid), [grid]);
  const dates = Array.from({ length: WINDOW }, (_, i) => addDays(from, i));
  const rooms = dates.flatMap((date, i) => placeRooms(roomsOn(date, i, seven.shifts), houses));
  const colorOf = (s: Shift) => jobs.find((j) => j.id === s.jobId)?.color ?? "";
  useLayoutEffect(() => {
    view.current = {
      houses,
      dates,
      today,
      rooms: rooms.map((r) => ({
        ...r,
        color: colorOf(r.shift),
        done: isWorked(r.shift, now),
      })),
    };
  });
  useDoor(!!scene.stage, {});

  const move = (by: 1 | -1) => {
    picture.slide(by);
    onMove(addDays(from, by));
  };
  const dots = (n: number) => `calc(var(--u) * ${n})`;
  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className="min-w-0 bg-background"
      style={
        {
          "--u": `${PHONE.unit}px`,
          height:
            "max(25rem, calc(100svh - var(--above, 0px) - var(--head, 64px) - var(--box, 0px)))",
        } as CSSProperties
      }
    >
      <div className="absolute inset-x-0 top-2 flex items-center justify-center gap-2 px-2">
        <Button
          variant="secondary"
          size="icon"
          aria-label={t("dayEarlier")}
          onClick={() => move(-1)}
        >
          <PixelIcon name="left" />
        </Button>
        <Plate className="min-w-40 text-center">
          <h2 className="text-lead font-bold" aria-live="polite">
            {f.range(dates[0]!, dates[WINDOW - 1]!)}
          </h2>
          <p className="text-label">{t("daysTitle")}</p>
        </Plate>
        <Button variant="secondary" size="icon" aria-label={t("dayLater")} onClick={() => move(1)}>
          <PixelIcon name="right" />
        </Button>
      </div>
      {[0, 6, 12, 18, 24].map((hour) => (
        <span
          key={hour}
          aria-hidden="true"
          className="absolute left-0.5 -translate-y-1/2 border border-line bg-paper px-0.5 text-[12px] leading-[14px] font-bold"
          style={{ top: dots(houses.y(hour * 60)) }}
        >
          {`${hour}:00`}
        </span>
      ))}
      <ol>
        {dates.map((date, i) => (
          <li key={i}>
            {rooms
              .filter((r) => r.house === i)
              .map((r) => (
                <RoomButton
                  key={r.shift.id}
                  room={r}
                  date={date}
                  job={jobs.find((j) => j.id === r.shift.jobId)}
                  wide={houses.width * grid.unit >= 92}
                />
              ))}
            <HouseDay
              date={date}
              day={seven.days.find((d) => d.date === date)}
              permit={permit}
              today={today}
              left={dots(houses.x(i))}
              width={dots(houses.width)}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ol>
    </SceneBox>
  );
}

/** The plate of a day over its house and, on a coming day, the time left on a sign before it. */
function HouseDay({
  date,
  day,
  permit,
  today,
  left,
  width,
  onSelect,
}: {
  date: DateString;
  day: CalendarDay | undefined;
  permit: boolean;
  today: DateString;
  left: string;
  width: string;
  onSelect: (date: DateString) => void;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const words = useWords();
  const place = { left, width };
  const time = permit && day?.left && words.timeLeft(day.left.binding);
  const facts = [f.date(date, "weekday"), time ? t("nameLeft", { time }) : ""];
  return (
    <>
      <button
        type="button"
        className="group absolute flex min-h-11 cursor-pointer items-start justify-center"
        style={{ ...place, top: PLATES_AT }}
        aria-label={facts.filter(Boolean).join(", ")}
        onClick={() => onSelect(date)}
      >
        <DayPlate date={date} today={today} />
      </button>
      {day?.left ? (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 flex h-11 items-center justify-center"
          style={place}
        >
          <TimeSign day={day} permit={permit} />
        </span>
      ) : null}
    </>
  );
}

/** The hours of one day that are worked: its own shifts, and the end of the night before. */
function roomsOn(date: DateString, house: number, shifts: Shift[]): Room[] {
  const before = addDays(date, -1);
  return shifts.flatMap((shift): Room[] => {
    if (shift.date === date)
      return [
        {
          shift,
          house,
          from: minuteOf(shift.start),
          to: shift.endsNextDay ? 1440 : minuteOf(shift.end),
          late: false,
        },
      ];
    if (shift.date === before && shift.endsNextDay && shift.end !== "00:00")
      return [{ shift, house, from: 0, to: minuteOf(shift.end), late: true }];
    return [];
  });
}

function RoomButton({
  room,
  date,
  job,
  wide,
}: {
  room: ReturnType<typeof placeRooms>[number];
  date: DateString;
  job: Job | undefined;
  wide: boolean;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const sheets = useSheets();
  const times = useShiftTimes();
  const { shift, late } = room;
  const dots = (n: number) => `calc(var(--u) * ${n})`;
  const lines = late
    ? [wide ? t("untilLong", { end: shift.end }) : t("until", { end: shortTime(shift.end) })]
    : wide
      ? [t("range", { start: shift.start, end: shift.end })]
      : [`${shortTime(shift.start)}–`, shortTime(shift.end, true)];
  const name = t("openShift", {
    job: job?.name ?? "",
    date: f.date(shift.date, "weekday"),
    times: late
      ? t("lateShift", { end: shift.end, date: f.date(shift.date, "weekday") })
      : times(shift),
  });
  return (
    <button
      type="button"
      disabled={isPending(shift)}
      aria-label={name}
      data-house={date}
      className="absolute flex items-start justify-center pt-1.5 focus-visible:z-10"
      style={{
        left: dots(room.x),
        top: dots(room.top),
        width: dots(room.width),
        height: dots(room.high),
      }}
      onClick={() => sheets.openShift({ shift })}
    >
      <span className="max-w-full border border-line bg-paper px-0.5 text-center text-[12px] leading-[14px] font-bold text-ink md:px-1">
        <span className="flex items-center justify-center gap-1">
          <LetterChip color={job?.color ?? ""} letter={letterOf(job?.name ?? "")} />
          {wide ? <span className="truncate">{job?.name}</span> : null}
        </span>
        {lines.map((line) => (
          <span key={line} className="block whitespace-nowrap">
            {line}
          </span>
        ))}
      </span>
    </button>
  );
}

const asHoursLeft = (d: OutlookDay, binding: OutlookDay["window"]): HoursLeft => ({
  date: d.date,
  windowStart: d.windowStart,
  windowEnd: d.date,
  binding,
});

/** Whether a room of this shift can be seen in these days. */
const roomTouches = (s: Shift, { from, to }: Days): boolean =>
  s.date <= to && (s.date >= from || (s.endsNextDay && addDays(s.date, 1) === from));

/** What the engine says about exactly these 7 days. */
export function SevenDaysBox({
  from,
  seven,
  today,
  permit,
  bufferMinutes,
  jobs,
  onFix,
}: {
  from: DateString;
  seven: SevenDays;
  today: DateString;
  permit: boolean;
  bufferMinutes: number;
  jobs: Job[];
  onFix: (s: OverStretch) => void;
}) {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const words = useWords();
  const { window: days, error, retry } = seven;
  if (seven.freshness === "old") return <StaleHours onRetry={retry} />;
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (seven.freshness === "counting") return <Counting />;
  if (!days) return <p role="status">{t("loadingDays")}</p>;
  const range = f.range(from, days.date);
  const { window, binding } = days;
  const stretch = seven.over.find(
    (s) => s.to >= today && s.worst.rule === window.rule && touches(s, { from, to: days.date }),
  );
  const isOver = window.status === "over";
  const shown = { from, to: days.date };
  const full = permit ? noTimeRuns(seven.days).filter((run) => touches(run, shown)) : [];
  // "No time left" is about work still to come; a tick needs time on every coming day
  const status = isOver ? "over" : full.length || !permit ? "caution" : "ok";
  const jobsHere = jobs.filter((j) =>
    seven.shifts.some((s) => s.jobId === j.id && roomTouches(s, shown)),
  );
  return (
    <>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1" aria-live="polite">
          <StatusWord status={status} className="text-lead">
            {isOver
              ? words.over(asStretch(days))
              : full.length
                ? words.noTime(full)
                : permit
                  ? null
                  : tf("noPermit")}
          </StatusWord>
          {isOver && full.length ? (
            <p className="font-bold text-status-caution">{words.noTime(full)}</p>
          ) : null}
          <p>
            {words.used(asHoursLeft(days, window))}{" "}
            {window.status === "caution" && days.date >= today
              ? words.buffer(window, bufferMinutes)
              : null}
          </p>
          {binding.rule === "vacation_daily_cap" && binding.status !== "ok" ? (
            <p className={binding.status === "over" ? "font-bold text-status-over" : ""}>
              {words.used(asHoursLeft(days, binding))}
            </p>
          ) : null}
        </div>
        {isOver && stretch ? <FixKey stretch={stretch} range={range} onFix={onFix} /> : null}
      </div>
      <LettersOrKey jobs={jobsHere} />
      <p className="text-tight text-soft [@media(max-height:700px)_and_(max-width:999px)]:hidden">
        {t("moveOn")}
      </p>
    </>
  );
}

/** Only while a coming shift can still be given up. */
function FixKey({
  stretch,
  range,
  onFix,
}: {
  stretch: OverStretch;
  range: string;
  onFix: (s: OverStretch) => void;
}) {
  const t = useTranslations("Calendar");
  if (!useCanFix(stretch)) return null;
  return (
    <Button variant="danger" aria-label={t("fixRange", { range })} onClick={() => onFix(stretch)}>
      {t("fix")}
    </Button>
  );
}

/** Exactly these 7 days as a stretch, for the shared words. */
const asStretch = (d: OutlookDay): OverStretch => ({
  from: d.windowStart,
  to: d.date,
  worst: d.window,
  worstFrom: d.windowStart,
  worstTo: d.date,
});
