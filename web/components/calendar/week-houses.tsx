"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { useSheets } from "@/components/sheets";
import { UniversityFirst } from "@/components/home/news";
import { StatusWord } from "@/components/status-word";
import { SceneBox, useScene } from "@/components/town/scene";
import { useDoor } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import { Counting, ErrorState, StaleHours } from "@/components/ui/states";
import { useQuery } from "@/lib/query";
import type {
  LimitSettings,
  VacationPeriod,
  CalendarDay,
  DateString,
  HoursLeft,
  Job,
  OutlookDay,
  OverStretch,
  Shift,
} from "@/lib/api";
import { addDays, daysBetween, startOfWeek } from "@/lib/dates";
import {
  areMixed,
  isStandardLimit,
  runsIntoNextDay,
  letterOf,
  isWorked,
  townDays,
} from "@/lib/facts";
import { canMove } from "@/lib/movement";
import { isWideHouse } from "@/lib/pixel/day-house";
import { PLACE_BESIDE } from "@/lib/pixel/day-room";
import { useFormat } from "@/lib/format";
import { shiftsKey } from "@/lib/shifts";
import { useFreshness } from "@/lib/use-slow-refresh";
import { useWords } from "@/lib/words";

import { DayPlate, TimeSign, useDayWords } from "./day-plot";
import { isPending, touches, type Days } from "./days";
import {
  HousesScene,
  SLIDE,
  bedIn,
  houseWidth,
  housesFor,
  roomWidthIn,
  minuteOf,
  placeRooms,
  type HouseView,
  type Houses,
  type HousesView,
  type PlacedRoom,
  type Room,
} from "./houses-scene";
import { LetterChip } from "./job-letter";
import { labelSizes, shortTime, textWidth, type LabelSizes } from "./labels";
import { hoursIf } from "./use-days";
import { LettersOrKey } from "./map-key";
import { useNoTimeWords } from "./no-time";
import { useCanFix } from "./overview-box";
import { useShiftTimes } from "./shift-slip";
import { useTextScale } from "./use-text-scale";

const WINDOW = 7;
/** One status answer holds the 7 days that end on each of 28 days. */
const OUTLOOK = 28;
/** The keys above the roofs, in CSS pixels at the usual text size. */
const KEYS = 58;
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
    /** The shifts are here: a night without one is a night asleep. */
    hasShifts: !!shifts.data,
    days: days.data ? hoursIf(freshness, days.data).days : [],
    error: status.error ?? shifts.error ?? days.error,
    retry: () => {
      for (const q of [status, shifts, days]) if (q.error) q.refetch();
    },
  };
}

type SevenDays = ReturnType<typeof useSevenDays>;

/** Seven houses for 7 days in a row; their walls are the hours of the day. */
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
  const view = useRef<HousesView | null>(null);
  const scene = useScene((frame) => {
    if (view.current) picture.draw(frame, view.current);
  }, "map");
  const grid = scene.grid ?? PHONE;
  const textScale = useTextScale();
  const { houses, sizes } = useMemo(() => {
    const cell = houseWidth(grid) * grid.unit;
    const labels = labelSizes(cell, textScale);
    const { plate, sign } = labels;
    return {
      sizes: labels,
      houses: housesFor(grid, {
        keys: KEYS * textScale,
        plate: plate.height,
        sign: sign.height,
      }),
    };
  }, [grid, textScale]);
  const dates = Array.from({ length: WINDOW }, (_, i) => addDays(from, i));
  const roomWords = useRoomWords(jobs, sizes, roomWidthIn(houses) * grid.unit);
  const roomsOf = (date: DateString, house: number): PlacedRoom[] => {
    const rooms = roomsOn(date, house, seven.shifts).map((part): Room => {
      const { lines, width } = roomWords(part);
      const label = Math.ceil((lines.length * sizes.times.line + LABEL_AT * 2) / grid.unit);
      const beside = houses.shape.width - Math.ceil(width / grid.unit) >= PLACE_BESIDE;
      return { ...part, label, beside };
    });
    return placeRooms(rooms, houses);
  };
  const rooms = dates.map(roomsOf);
  useLayoutEffect(() => {
    const isKnown = seven.freshness === "known";
    const town = townDays(seven.days, seven.shifts, jobs, today, now);
    const houseOf = (date: DateString, placed: PlacedRoom[]): HouseView => ({
      weekday: weekdayOf(date),
      ground: isKnown
        ? groundOf(
            town.find((d) => d.date === date),
            permit,
          )
        : "bare",
      bed: seven.hasShifts ? bedIn(placed, houses) : null,
      rooms: placed.map((r) => {
        const job = jobs.find((j) => j.id === r.shift.jobId);
        const letter = letterOf(job?.name ?? "");
        return { ...r, color: job?.color ?? "", letter, done: isWorked(r.shift, now) };
      }),
    });
    const [before, after] = [addDays(from, -1), addDays(from, WINDOW)];
    view.current = {
      houses,
      days: [
        houseOf(before, roomsOf(before, -1)),
        ...dates.map((date, i) => houseOf(date, rooms[i]!)),
        houseOf(after, roomsOf(after, WINDOW)),
      ],
      over: seven.window?.window.status === "over",
    };
  });
  useDoor(!!scene.stage, {});

  const words = useRef<HTMLOListElement>(null);
  useSlide(words, from, houses.width * grid.unit);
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
            "max(25.5rem, calc(100svh - var(--above, 0px) - var(--head, 64px) - var(--box, 0px)))",
        } as CSSProperties
      }
    >
      <div className="absolute inset-x-0 top-1.5 flex items-center justify-center gap-2 px-2">
        <Button
          variant="secondary"
          size="icon"
          aria-label={t("dayEarlier")}
          onClick={() => move(-1)}
        >
          <PixelIcon name="left" />
        </Button>
        <Plate className="min-w-[min(10rem,50vw)] text-center">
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
          className="absolute left-0.5 -translate-y-1/2 border border-line bg-paper px-0.5 leading-[1.08] font-bold"
          style={{ top: dots(houses.y(hour * 60)), fontSize: sizes.times.font }}
        >
          {`${hour}:00`}
        </span>
      ))}
      <ol ref={words}>
        {dates.map((date, i) => (
          <li key={date}>
            {rooms[i]!.map((r) => (
              <RoomButton
                key={r.shift.id}
                room={r}
                date={date}
                job={jobs.find((j) => j.id === r.shift.jobId)}
                words={roomWords(r)}
                font={sizes.times.font}
              />
            ))}
            <HouseDay
              date={date}
              day={seven.days.find((d) => d.date === date)}
              permit={permit}
              today={today}
              houses={houses}
              lines={sizes.plate.lines}
              signFont={sizes.sign.font}
              left={houses.x(i)}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ol>
    </SceneBox>
  );
}

/** 0 is Monday, as in startOfWeek. */
const weekdayOf = (date: DateString): number => daysBetween(startOfWeek(date), date);

/** Snow, grass and flowers as on the map; bare earth where nobody knows the hours. */
function groundOf(
  day: ReturnType<typeof townDays>[number] | undefined,
  permit: boolean,
): HouseView["ground"] {
  if (!day || day.past) return "bare";
  if (!day.room || !permit) return "snow";
  return day.vacation ? "flowers" : "grass";
}

/** The words slide with their houses when the days move on by one. */
function useSlide(list: RefObject<HTMLElement | null>, from: DateString, width: number) {
  const last = useRef(from);
  useEffect(() => {
    const by = daysBetween(last.current, from);
    last.current = from;
    if (Math.abs(by) !== 1 || !canMove() || !list.current?.animate) return;
    list.current.animate(
      [{ transform: `translateX(${by * width}px)` }, { transform: "none" }],
      SLIDE,
    );
  }, [list, from, width]);
}

/** The door of a house with the plate of its day and, on a coming day, the time left on a sign. */
function HouseDay({
  date,
  day,
  permit,
  today,
  houses,
  lines,
  signFont,
  left,
  onSelect,
}: {
  date: DateString;
  day: CalendarDay | undefined;
  permit: boolean;
  today: DateString;
  houses: Houses;
  lines: 1 | 2;
  signFont: number;
  left: number;
  onSelect: (date: DateString) => void;
}) {
  const dayWords = useDayWords();
  const dots = (n: number) => `calc(var(--u) * ${n})`;
  const { shape, door, ground } = houses;
  const isWide = isWideHouse(shape.width);
  return (
    <button
      type="button"
      className="group absolute cursor-pointer focus-visible:z-10"
      style={{
        left: dots(left),
        width: dots(shape.width),
        top: dots(ground - shape.front - shape.floor),
        height: dots(shape.floor + shape.front),
      }}
      aria-label={dayWords(day, date, permit).filter(Boolean).join(", ")}
      onClick={() => onSelect(date)}
    >
      <span className="absolute top-0 -translate-x-1/2" style={{ left: dots(door) }}>
        <DayPlate date={date} today={today} lines={lines} />
      </span>
      {day?.left ? (
        <span
          className="absolute bottom-0.5 -translate-x-1/2"
          style={{ left: isWide ? "74%" : "50%" }}
        >
          <TimeSign day={day} permit={permit} font={signFont} />
        </span>
      ) : null}
    </button>
  );
}

type RoomPart = Pick<Room, "shift" | "house" | "from" | "to" | "late">;

/** The hours of one day that are worked: its own shifts, and the end of the night before. */
function roomsOn(date: DateString, house: number, shifts: Shift[]): RoomPart[] {
  const before = addDays(date, -1);
  return shifts.flatMap((shift): RoomPart[] => {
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
    if (shift.date === before && runsIntoNextDay(shift))
      return [{ shift, house, from: 0, to: minuteOf(shift.end), late: true }];
    return [];
  });
}

/** From the top of a room to its words, in CSS pixels; wide rooms have it at the side too. */
const LABEL_AT = 3;
/** The letter chip, the gap after it, and the edges of the label, in letters of its size. */
const CHIP_ROOM = 1.3;
const LABEL_EDGES = 6;
/** How far a long name may reach into the air before the student, in dots. */
const NAME_OVER = 4;
/** On a narrow house the label is as wide as the room: only its lines and paddings are lost. */
const NARROW_EDGES = 4;

type RoomWords = {
  /** The first line stands after the letter of the job. */
  lines: string[];
  /** The first line is the name of the job; a long one is cut, times never are. */
  name: boolean;
  /** CSS pixels the label needs. */
  width: number;
};

/** The words in a room: "Konbini / 17:00–22:00", or on a narrow house "17– / 22". */
function useRoomWords(jobs: Job[], { names, times }: LabelSizes, room: number) {
  const t = useTranslations("Calendar");
  return ({ shift, late }: RoomPart): RoomWords => {
    const wide = (text: string) => textWidth(text, times.font);
    const chip = CHIP_ROOM * times.font;
    const hours = late
      ? t("untilLong", { end: shift.end })
      : t("range", { start: shift.start, end: shift.end });
    if (names && wide(hours) + LABEL_EDGES <= room) {
      const name = jobs.find((j) => j.id === shift.jobId)?.name ?? "";
      return { lines: [name, hours], name: true, width: wide(hours) + LABEL_EDGES };
    }
    // "to" and "1:30", as "20–" and "1:30"
    const [until = "", ...rest] = t("until", { end: shortTime(shift.end) }).split(" ");
    const [first, second] = late
      ? [until, rest.join(" ")]
      : [`${shortTime(shift.start)}–`, shortTime(shift.end, true)];
    const fits = wide(first) + chip <= room - NARROW_EDGES;
    const lines = (fits ? [first, second] : ["", first, second]).filter((l, i) => l || i === 0);
    return { lines, name: false, width: room };
  };
}

function RoomButton({
  room,
  date,
  job,
  words,
  font,
}: {
  room: PlacedRoom;
  date: DateString;
  job: Job | undefined;
  words: RoomWords;
  font: number;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const sheets = useSheets();
  const times = useShiftTimes();
  const { shift, late, beside } = room;
  const dots = (n: number) => `calc(var(--u) * ${n})`;
  const [first, ...others] = words.lines;
  const day = f.date(shift.date, "weekday");
  const name = t("openShift", {
    job: job?.name ?? "",
    date: day,
    times: late ? t("lateShift", { end: shift.end, date: day }) : times(shift),
  });
  return (
    <button
      type="button"
      disabled={isPending(shift)}
      aria-label={name}
      data-house={date}
      className={`absolute flex items-start hover:brightness-110 focus-visible:z-10 ${
        beside ? "justify-start" : "justify-center"
      }`}
      style={{
        left: dots(room.x),
        top: dots(room.top),
        width: dots(room.width),
        height: dots(room.high),
        paddingBlock: LABEL_AT,
        paddingInline: beside ? LABEL_AT : 0,
      }}
      onClick={() => sheets.openShift({ shift })}
    >
      <span
        className="border border-line bg-paper px-px text-center leading-[1.08] font-bold text-ink"
        style={{
          fontSize: font,
          maxWidth: beside ? dots(room.width - PLACE_BESIDE + NAME_OVER) : "100%",
        }}
      >
        <span className="flex items-center justify-center gap-0.5">
          <LetterChip color={job?.color ?? ""} letter={letterOf(job?.name ?? "")} />
          {first ? (
            <span className={words.name ? "truncate" : "whitespace-nowrap"}>{first}</span>
          ) : null}
        </span>
        {others.map((line) => (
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
  limits,
  vacations,
  jobs,
  onFix,
}: {
  from: DateString;
  seven: SevenDays;
  today: DateString;
  permit: boolean;
  limits: LimitSettings;
  vacations: VacationPeriod[];
  jobs: Job[];
  onFix: (s: OverStretch) => void;
}) {
  const t = useTranslations("Calendar");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const words = useWords();
  const noTimeWords = useNoTimeWords();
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
  const noTime = permit ? noTimeWords(seven.days, today, shown) : null;
  // "No time left" is about work still to come; a tick needs time on every coming day
  const status = isOver ? "over" : noTime || !permit ? "caution" : "ok";
  const jobsHere = jobs.filter((j) =>
    seven.shifts.some((s) => s.jobId === j.id && roomTouches(s, shown)),
  );
  return (
    <>
      <div className="flex items-center gap-3 min-[1000px]:gap-6">
        <div className="min-w-0 flex-1" aria-live="polite">
          <StatusWord status={status} className="text-lead">
            {isOver ? words.over(asStretch(days)) : (noTime ?? (permit ? null : tf("noPermit")))}
          </StatusWord>
          {isOver && noTime ? <p className="font-bold text-status-caution">{noTime}</p> : null}
          <p>
            {words.used(asHoursLeft(days, window))}{" "}
            {window.status === "caution" && days.date >= today
              ? words.buffer(window, limits.safetyBufferMinutes)
              : null}
          </p>
          {isStandardLimit(limits.mode, window) && areMixed(shown, vacations) ? (
            <UniversityFirst limit={window} />
          ) : null}
          {binding.rule === "vacation_daily_cap" && binding.status !== "ok" ? (
            <p className={binding.status === "over" ? "font-bold text-status-over" : ""}>
              {words.used(asHoursLeft(days, binding))}
            </p>
          ) : null}
        </div>
        {isOver && stretch ? <FixKey stretch={stretch} range={range} onFix={onFix} /> : null}
      </div>
      <div className="flex flex-col gap-2 min-[1000px]:flex-1 min-[1000px]:border-l-2 min-[1000px]:border-line min-[1000px]:pl-6">
        <LettersOrKey jobs={jobsHere} />
        <p className="text-tight text-soft [@media(max-height:700px)_and_(max-width:999px)]:hidden">
          {t("moveOn")}
        </p>
      </div>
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
