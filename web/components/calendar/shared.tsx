"use client";

import { Moon, Palmtree } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, type TouchEvent } from "react";

import { useSheets } from "@/components/sheets";
import { Skeleton } from "@/components/ui/states";
import type { CalendarDay, Job, OverStretch, Shift, Status } from "@/lib/api";
import { dayDone, isDone, type Run } from "@/lib/calendar";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";
import type { Segment } from "@/lib/track";

/** What every part of the calendar draws from. */
export type CalendarData = {
  /** Undefined until loaded: the frame is already there, only its content is awaited. */
  byDate?: Map<string, CalendarDay>;
  /** Stretches over a limit in the days shown. */
  over: OverStretch[];
  segments: Map<string, Segment[]>;
  jobs: Job[];
  today: string;
  /** Minutes since midnight, in the user's time zone. */
  minute: number;
  /** How the week being fixed stands now. */
  fixStatus?: Status;
  /** Whether a day belongs to the week being fixed. */
  fixing: (d: string) => boolean;
};

export const isPending = (s: Shift) => s.id.startsWith("pending-");

export const jobOf = (jobs: Job[], s: Segment) => jobs.find((j) => j.id === s.shift.jobId);

const leftInk: Record<Status, string> = {
  ok: "text-accent-strong",
  caution: "text-caution",
  over: "text-over",
};

/**
 * The time left on a day, as the rules engine gives it: what could be added on
 * that day alone. Nothing for past days. Never add these up: days close
 * together share the same hours.
 */
export function useLeft(day: CalendarDay | undefined) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  if (!day?.left) return null;
  const { binding: m, windowStart, windowEnd } = day.left;
  const time = f.duration(m.remainingMinutes);
  const over = m.remainingMinutes < 0;
  return {
    ink: leftInk[m.status],
    text: t(over ? "leftOver" : "left", { time }),
    /** For a phone's small squares. */
    short: over ? t("leftOverShort", { time }) : time,
    /** With the limit that decides it and its exact days. */
    why:
      // A vacation day's own limit is about the day that is already named here.
      m.rule === "vacation_daily_cap" && m.date === day.date
        ? t(over ? "leftOverWhyDay" : "leftWhyDay", { time, cap: f.duration(m.capMinutes) })
        : t(over ? "leftOverWhy" : "leftWhy", {
            time,
            cap: f.duration(m.capMinutes),
            range:
              m.rule === "vacation_daily_cap" && m.date
                ? f.date(m.date, "weekday")
                : f.rangeShort(windowStart, windowEnd),
          }),
    spoken: t(over ? "leftOver" : m.status === "caution" ? "leftInBuffer" : "left", { time }),
  };
}

/** The chosen day's time left, naming the limit and the days that decide it. */
export function DayLeft({ date, data }: { date: string; data: CalendarData }) {
  const left = useLeft(data.byDate?.get(date));
  return left ? (
    <p className={`text-sm leading-tight font-medium text-pretty tabular-nums ${left.ink}`}>
      {left.why}
    </p>
  ) : null;
}

/** Words for one day: its hours ("5h planned" ahead, "5h worked" after) and its full label. */
export function useDay(date: string, data: CalendarData) {
  const t = useTranslations("Calendar");
  const ts = useTranslations("Status");
  const f = useFormat();
  const day = data.byDate?.get(date);
  const segments = data.segments.get(date) ?? [];
  const status = day?.status ?? "ok";
  const hours = day?.minutes
    ? t(dayDone(date, segments, data.today, data.minute) ? "hoursWorked" : "hoursPlanned", {
        time: f.duration(day.minutes),
      })
    : null;
  const long = f.date(date, "long");
  const label = hours
    ? t("dayLabel", { date: long, hours, status: ts(status) })
    : t("dayLabelEmpty", { date: long, status: ts(status) });
  const left = useLeft(day);
  // Everything the cell shows: whose shifts, the time left, vacation shading, the outline.
  const more = [
    ...segments.map((s) => {
      const job = jobOf(data.jobs, s)?.name ?? "";
      return s.continued
        ? t("dayLabelNight", { job, end: s.shift.end })
        : t("dayLabelJob", { job, start: s.shift.start });
    }),
    ...(left ? [left.spoken] : []),
    ...(day?.kind === "vacation" ? [t("dayLabelVacation")] : []),
    ...(data.fixing(date) ? [t("dayLabelFixing")] : []),
  ].join(", ");
  return {
    day,
    segments,
    status,
    hours,
    left,
    long,
    /** "Mon, Dec 28", for a phone. */
    short: f.date(date, "weekday"),
    label: !data.byDate
      ? t("dayLabelLoading", { date: long })
      : more
        ? t("dayLabelMore", { label, more })
        : label,
  };
}

/** A day's hours in words, holding their place until they are known. */
export function DayHoursText({ date, data }: { date: string; data: CalendarData }) {
  const t = useTranslations("Calendar");
  const { hours } = useDay(date, data);
  if (!data.byDate) return <Skeleton className="my-0.5 h-4 w-24 rounded-md!" />;
  return <p className="truncate text-sm leading-tight text-muted">{hours ?? t("noShiftsDay")}</p>;
}

/** Words for one shift, or for the piece of it that falls on a day. */
export function useShiftText(segment: Segment, data: CalendarData) {
  const t = useTranslations("Calendar");
  const tc = useTranslations("Common");
  const f = useFormat();
  const { shift } = segment;
  const job = jobOf(data.jobs, segment)?.name ?? "";
  const branches = useQuery(shift.branchId ? `branches:${shift.jobId}` : null, (api) =>
    api.listBranches(shift.jobId),
  );
  const branch = branches.data?.find((b) => b.id === shift.branchId)?.name;
  const range = { start: shift.start, end: shift.end };
  const time = segment.continued
    ? t("continuedFrom", { end: shift.end, day: f.date(shift.date, "weekdayShort") })
    : tc(shift.endsNextDay ? "timeRangeNextDay" : "timeRange", range);
  const hours =
    !isPending(shift) && shift.workedMinutes && !segment.continued
      ? t(isDone(shift, data.today, data.minute) ? "hoursWorked" : "hoursPlanned", {
          time: f.duration(shift.workedMinutes),
        })
      : null;
  // Each day counts its own side of midnight, so the two days show less.
  const hoursLong =
    hours && shift.endsNextDay && shift.end !== "00:00" ? t("hoursOverTwoDays", { hours }) : hours;
  return {
    job,
    branch,
    time,
    /** For tight places, where a moon says "next day". */
    timeShort: segment.continued ? t("untilTime", { end: shift.end }) : tc("timeRange", range),
    hours: hoursLong,
    label: hours
      ? t("shiftLabelHours", { job, time, hours: hoursLong ?? hours })
      : t("shiftLabel", { job, time }),
  };
}

const seventh = 100 / 7;

/** Where a run sits across a week row. */
const runStyle = (r: Run<unknown>) => ({
  left: `${r.from * seventh}%`,
  width: `${(r.to - r.from + 1) * seventh}%`,
});

const bandLook: Record<Status, string> = {
  ok: "top-auto! h-0.5 bg-band-ok",
  caution:
    "bg-[repeating-linear-gradient(90deg,var(--caution-mark)_0_7px,transparent_7px_11px)] text-caution",
  over: "bg-over text-over-foreground",
};

/**
 * The bands of one week row (SPEC §9.2): solid red over the limit, dashed
 * amber inside the buffer, a hairline of teal with room to spare. Each is one
 * unbroken piece across the days it covers. With `words`, wide screens spell
 * the status out in the band; it is always in the legend and in every day's
 * accessible name too.
 */
export function Bands({
  runs,
  words = false,
  overWords,
  className = "",
}: {
  runs: Run<Status>[];
  words?: boolean;
  /** What a red band says: how far over, and the exact days. */
  overWords?: (r: Run<Status>) => string | undefined;
  className?: string;
}) {
  const ts = useTranslations("Status");
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 forced-color-adjust-none ${words ? "h-1.5 lg:h-4" : "h-1.5"} ${className}`}
    >
      {runs.map((r) => (
        <span key={r.from} className="absolute inset-y-0" style={runStyle(r)}>
          <span
            className={`absolute inset-y-0 flex items-center overflow-hidden text-xs leading-none font-semibold whitespace-nowrap ${
              r.starts ? "left-1 rounded-l-full sm:left-1.5" : "left-0"
            } ${r.ends ? "right-1 rounded-r-full sm:right-1.5" : "right-0"} ${bandLook[r.value]} ${
              words && r.value === "caution"
                ? `lg:border-y-[1.5px] lg:border-dashed lg:border-caution-mark lg:bg-caution-soft lg:bg-none ${r.starts ? "lg:border-l-[1.5px]" : ""} ${r.ends ? "lg:border-r-[1.5px]" : ""}`
                : ""
            }`}
          >
            {words && r.value !== "ok" ? (
              <span className="px-2.5 max-lg:hidden">
                {(r.value === "over" ? overWords?.(r) : undefined) ?? ts(r.value)}
              </span>
            ) : null}
          </span>
        </span>
      ))}
    </div>
  );
}

/** A red band's words, when it is long enough to hold them: "1h over, Jan 4 – 10". */
export function useOverWords(days: string[], over: OverStretch[]) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  return (r: Run<Status>) => {
    if (r.to - r.from < 2) return undefined;
    const [first, last] = [days[r.row * 7 + r.from]!, days[r.row * 7 + r.to]!];
    const s = over
      .filter((o) => o.worstFrom <= last && o.worstTo >= first)
      .sort((a, b) => a.worst.remainingMinutes - b.worst.remainingMinutes)[0];
    return (
      s &&
      t("bandOver", {
        over: f.duration(s.worst.remainingMinutes),
        range:
          s.worstFrom === s.worstTo
            ? f.date(s.worstFrom, "short")
            : f.rangeShort(s.worstFrom, s.worstTo),
      })
    );
  };
}

/** Vacation as one continuous shaded stretch per week row, behind the days. */
export function VacationShade({ runs }: { runs: Run<true>[] }) {
  return runs.map((r) => (
    <span
      key={r.from}
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 bg-vacation"
      style={runStyle(r)}
    >
      <span className="hatch absolute inset-0 opacity-55" />
    </span>
  ));
}

/** In the colour of what is wrong with it, not the teal of a week that is fine. */
export const fixBorder: Record<Status, string> = {
  ok: "border-accent",
  caution: "border-caution-mark",
  over: "border-over",
};

/** The outline round the 7 days being fixed, open where it carries on in another row. */
export function FixOutline({ runs, status }: { runs: Run<true>[]; status?: Status }) {
  return runs.map((r) => (
    <span
      key={r.from}
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 z-10"
      style={runStyle(r)}
    >
      <span
        className={`absolute inset-0 border-y-[3px] ${status ? fixBorder[status] : "border-accent"} ${
          r.starts ? "rounded-l-2xl border-l-[3px]" : ""
        } ${r.ends ? "rounded-r-2xl border-r-[3px]" : ""}`}
      />
    </span>
  ));
}

export function VacationTag() {
  const t = useTranslations("Calendar");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-vacation px-2.5 py-1 text-xs font-semibold text-vacation-ink">
      <Palmtree className="size-3.5" aria-hidden="true" />
      {t("vacationDay")}
    </span>
  );
}

/** A shift as a compact card that opens the editor. */
export function ShiftCard({ segment, data }: { segment: Segment; data: CalendarData }) {
  const sheets = useSheets();
  const text = useShiftText(segment, data);
  const { shift } = segment;
  const pending = isPending(shift);
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={text.label}
      onClick={() => sheets.openShift({ shift })}
      className="flex min-h-14 min-w-0 flex-1 basis-32 items-center gap-2.5 rounded-xl bg-surface py-2 pr-2.5 pl-2 text-left transition-transform duration-150 ease-(--ease-out) active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100"
    >
      <span
        className="w-1.5 shrink-0 self-stretch rounded-full"
        style={{ background: jobOf(data.jobs, segment)?.color ?? "var(--muted)" }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate leading-snug font-semibold">
          {text.job}
          {text.branch ? (
            <span className="ml-1.5 text-sm font-normal text-muted">{text.branch}</span>
          ) : null}
        </span>
        <span className="flex items-center gap-1 text-sm text-muted tabular-nums">
          {segment.continued || segment.continues ? <Moon className="size-3.5 shrink-0" /> : null}
          <span className="truncate">{text.timeShort}</span>
        </span>
      </span>
    </button>
  );
}

/**
 * A sideways flick on a phone. Vertical moves stay the page's own scrolling,
 * and flicks from the screen's edge stay the browser's.
 */
export function useFlick(onFlick: (direction: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      const p = e.touches[0];
      const edge = p && (p.clientX < 20 || p.clientX > window.innerWidth - 20);
      start.current = p && e.touches.length === 1 && !edge ? { x: p.clientX, y: p.clientY } : null;
    },
    onTouchEnd: (e: TouchEvent) => {
      const p = e.changedTouches[0];
      const s = start.current;
      start.current = null;
      if (!p || !s) return;
      const dx = p.clientX - s.x;
      if (Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(p.clientY - s.y)) {
        onFlick(dx < 0 ? 1 : -1);
      }
    },
  };
}
