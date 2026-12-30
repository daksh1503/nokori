"use client";

import { Moon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { KeyboardEvent } from "react";

import {
  Bands,
  FixOutline,
  isPending,
  jobOf,
  useDay,
  useFlick,
  useOverWords,
  VacationShade,
  type CalendarData,
} from "@/components/calendar/shared";
import type { Job } from "@/lib/api";
import { runs } from "@/lib/calendar";
import { addDays, sameMonth } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { jobVars, pct, type Segment } from "@/lib/track";

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * Six weeks in one quiet grid. Rows never change height, so moving through
 * the months never moves the page. Arrow keys walk the days.
 */
export function MonthGrid({
  days,
  anchor,
  selected,
  onSelect,
  onStep,
  onFlick,
  data,
  label,
}: {
  days: string[];
  anchor: string;
  selected: string;
  onSelect: (d: string) => void;
  /** An arrow key, which may lead out of the month. */
  onStep: (d: string) => void;
  onFlick: (direction: 1 | -1) => void;
  data: CalendarData;
  label: string;
}) {
  const f = useFormat();
  const flick = useFlick(onFlick);
  const overWords = useOverWords(days, data.over);

  const onKeyDown = (e: KeyboardEvent) => {
    const by = STEP[e.key];
    if (by === undefined || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    onStep(addDays(selected, by));
  };

  const bands = runs(days, (d) => data.byDate?.get(d)?.status ?? null);
  const outline = runs(days, (d) => (data.fixing(d) ? (true as const) : null));
  const vacation = runs(days, (d) =>
    data.byDate?.get(d)?.kind === "vacation" ? (true as const) : null,
  );
  const at = days.indexOf(selected);

  return (
    <div
      role="grid"
      aria-label={label}
      aria-busy={!data.byDate}
      onKeyDown={onKeyDown}
      className="touch-pan-y overflow-hidden rounded-[20px] bg-card shadow-card max-[359px]:-mx-3"
      {...flick}
    >
      <div role="row" className="grid h-(--head) grid-cols-7">
        {days.slice(0, 7).map((d) => (
          <div
            key={d}
            role="columnheader"
            className="flex items-center justify-center gap-0.5 text-[11px] font-semibold text-muted sm:justify-start sm:gap-1.5 sm:px-2.5 sm:text-sm"
          >
            <span>{f.date(d, "weekdayShort")}</span>
            <span lang="ja" aria-hidden="true" className="font-medium">
              {f.kanji(d)}
            </span>
          </div>
        ))}
      </div>
      <div className="relative">
        {Array.from({ length: 6 }, (_, row) => (
          <div
            key={row}
            role="row"
            className="relative grid h-(--row) grid-cols-7 border-t border-rule"
          >
            <VacationShade runs={vacation.filter((r) => r.row === row)} />
            {days.slice(row * 7, row * 7 + 7).map((d) => (
              <Day
                key={d}
                date={d}
                inMonth={sameMonth(d, anchor)}
                selected={d === selected}
                tabbable={at < 0 ? d === days[0] : d === selected}
                onSelect={onSelect}
                data={data}
              />
            ))}
            <Bands
              words
              overWords={overWords}
              runs={bands.filter((r) => r.row === row)}
              className="bottom-[3px]"
            />
            <FixOutline runs={outline.filter((r) => r.row === row)} status={data.fixStatus} />
          </div>
        ))}
        {/* One ring that glides to the day you pick. */}
        {at >= 0 ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-10 h-(--row) w-[calc(100%/7)] p-px transition-transform duration-200 ease-(--ease-out)"
            style={{ transform: `translate(${(at % 7) * 100}%, ${Math.floor(at / 7) * 100}%)` }}
          >
            <span className="block size-full rounded-xl border-2 border-pick" />
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Day({
  date,
  inMonth,
  selected,
  tabbable,
  onSelect,
  data,
}: {
  date: string;
  inMonth: boolean;
  selected: boolean;
  tabbable: boolean;
  onSelect: (d: string) => void;
  data: CalendarData;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  const { day, segments, label, left } = useDay(date, data);
  const today = date === data.today;
  const hours = day?.minutes ? f.duration(day.minutes) : null;
  return (
    <div
      role="gridcell"
      className="relative min-w-0 border-rule not-first:border-l has-focus-visible:z-[1]"
    >
      <button
        type="button"
        data-date={date}
        tabIndex={tabbable ? 0 : -1}
        onClick={() => onSelect(date)}
        aria-pressed={selected}
        aria-current={today ? "date" : undefined}
        aria-label={label}
        className={`@container flex size-full scroll-mt-20 flex-col text-left transition-colors duration-150 focus-visible:rounded-[14px] focus-visible:-outline-offset-6 max-lg:scroll-mb-[calc(4.25rem+var(--panel)+1.5rem+env(safe-area-inset-bottom))] max-sm:items-center max-sm:pt-0.5 sm:px-1.5 sm:pt-1.5 ${
          inMonth || day?.kind === "vacation" ? "" : "bg-background/50"
        } [@media(hover:hover)]:hover:bg-foreground/5`}
      >
        <span className="flex items-center justify-between gap-1 sm:w-full">
          <span
            className={`flex h-6 min-w-6 items-center justify-center rounded-lg text-sm tabular-nums sm:h-7 sm:text-base ${
              today
                ? "bg-pick font-bold text-pick-ink sm:min-w-7"
                : inMonth
                  ? "font-semibold sm:min-w-0 sm:pl-1"
                  : "text-muted sm:min-w-0 sm:pl-1"
            }`}
          >
            {Number(date.slice(8))}
          </span>
          {/* Wide screens: the day itself, midnight to midnight, with its shifts in it. */}
          {data.byDate && segments.length ? (
            <span
              aria-hidden="true"
              className="relative mx-1.5 hidden h-2 min-w-0 flex-1 overflow-hidden rounded-full forced-color-adjust-none xl:block"
              style={{ background: "var(--strip-x)" }}
            >
              {segments.map((s) => (
                <span
                  key={s.shift.id + s.from}
                  className="absolute inset-y-0 rounded-full"
                  style={{
                    left: pct(s.from),
                    width: pct(s.to - s.from),
                    background: jobOf(data.jobs, s)?.color ?? "var(--muted)",
                  }}
                />
              ))}
            </span>
          ) : null}
          {hours ? (
            <span className="text-xs font-semibold whitespace-nowrap tabular-nums max-xl:tracking-[-0.03em] max-sm:hidden xl:pr-1">
              {hours}
            </span>
          ) : null}
        </span>

        {/* What could still be added on this day alone. */}
        {left ? (
          <span
            className={`hidden text-xs leading-4 font-semibold whitespace-nowrap tabular-nums sm:block sm:pl-1 ${left.ink}`}
          >
            {left.text}
          </span>
        ) : (
          <span className="hidden h-4 sm:block" />
        )}

        {/* Phones: the day's hours in the colours of its jobs. */}
        {hours ? (
          <span
            className="mt-px flex h-4 w-[calc(100%-8px)] items-center justify-center rounded-[5px] text-[min(0.75rem,25cqi)] leading-none font-semibold tracking-[-0.03em] whitespace-nowrap text-white forced-color-adjust-none sm:hidden"
            style={{ background: colours(segments, data.jobs) }}
          >
            {hours}
          </span>
        ) : null}

        {!data.byDate && inMonth ? (
          <span className="skeleton mt-1 h-3.5 w-8 rounded-[5px] sm:hidden" />
        ) : null}

        {left ? (
          <span
            className={`mt-auto mb-2.5 text-[min(0.75rem,25cqi)] leading-none font-semibold tracking-[-0.03em] whitespace-nowrap tabular-nums sm:hidden ${left.ink}`}
          >
            {left.short}
          </span>
        ) : null}

        {/* Wider: each shift's job and start. */}
        <span className="mt-0.5 hidden w-full gap-0.5 sm:grid">
          {!data.byDate && inMonth ? <span className="skeleton h-5 w-3/5 rounded-md" /> : null}
          {segments.slice(0, segments.length > 2 ? 1 : 2).map((s) => (
            <Chip key={s.shift.id + s.from} segment={s} job={jobOf(data.jobs, s)} />
          ))}
          {segments.length > 2 ? (
            <span className="px-1.5 text-xs font-medium text-muted">
              {t("moreShifts", { count: segments.length - 1 })}
            </span>
          ) : null}
        </span>
      </button>
    </div>
  );
}

/** The day's job colours side by side, with a hard edge between them. */
function colours(segments: Segment[], jobs: Job[]): string {
  const list = [...new Set(segments.map((s) => jobOf(jobs, s)?.color ?? "var(--muted)"))];
  if (list.length < 2) return list[0] ?? "var(--muted)";
  const share = 100 / list.length;
  return `linear-gradient(100deg, ${list.map((c, i) => `${c} ${i * share}% ${(i + 1) * share}%`).join(", ")})`;
}

function Chip({ segment, job }: { segment: Segment; job?: Job }) {
  const { shift, continued } = segment;
  const color = job?.color ?? "var(--muted)";
  return (
    <span
      className={`shift-chip flex h-[1.125rem] min-w-0 items-center gap-1 overflow-hidden rounded-md pr-1 text-xs ${isPending(shift) ? "opacity-60" : ""}`}
      style={jobVars(job?.color)}
    >
      <span
        className="h-full w-1 shrink-0 forced-color-adjust-none"
        style={{ background: color }}
      />
      <span className="min-w-0 flex-1 truncate font-semibold">{job?.name}</span>
      <span className="hidden shrink-0 items-center gap-0.5 tabular-nums @[92px]:flex">
        {continued ? <Moon className="size-3" /> : null}
        {continued ? shift.end : shift.start}
      </span>
    </span>
  );
}
