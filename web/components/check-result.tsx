"use client";

import {
  AlertOctagon,
  AlertTriangle,
  CalendarCheck2,
  CalendarX2,
  CheckCircle2,
  CircleDashed,
  WifiOff,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { DotDigits } from "@/components/dot-digits";
import { Button } from "@/components/ui/button";
import { statusBg } from "@/components/status-pill";
import {
  ApiError,
  type Job,
  type ShiftCheck,
  type ShiftConflict,
  type ShiftIssue,
  type Window,
} from "@/lib/api";
import { splitMinutes } from "@/lib/duration";
import { land } from "@/lib/focus";
import { useFormat } from "@/lib/format";

export type Verdict = "overlap" | "over" | "caution" | "safe";

export function verdictOf(check: ShiftCheck): Verdict {
  if (check.overlaps.length) return "overlap";
  if (!check.safe) return "over";
  if (check.issues.some((i) => i.status === "caution")) return "caution";
  return "safe";
}

const ink: Record<Verdict, string> = {
  safe: "text-deck-ok",
  caution: "text-deck-caution",
  over: "text-deck-over",
  overlap: "text-deck-over",
};

const icons = {
  safe: CheckCircle2,
  caution: AlertTriangle,
  over: AlertOctagon,
  overlap: CalendarX2,
};

/** The list of existing shifts a new one would overlap. */
export function OverlapList({
  overlaps,
  jobs,
}: {
  overlaps: ShiftConflict[];
  jobs: Job[] | undefined;
}) {
  const t = useTranslations("Shift");
  const tc = useTranslations("Common");
  const f = useFormat();
  return (
    <ul className="mt-1.5 space-y-1 text-sm">
      {overlaps.map((o) => {
        const job = jobs?.find((j) => j.id === o.jobId);
        return (
          <li key={o.id} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full ring-1 ring-white/40"
              style={{ background: job?.color ?? "currentColor" }}
              aria-hidden="true"
            />
            {t("overlapItem", {
              range: `${f.date(o.date, "weekday")} ${tc("timeRange", { start: o.start, end: o.end })}`,
              job: job?.name ?? "",
            })}
          </li>
        );
      })}
    </ul>
  );
}

/** Worst first: what goes over, then what is deepest into the buffer. */
const bySeverity = (issues: ShiftIssue[]) =>
  [...issues].sort((a, b) => a.remainingMinutes - b.remainingMinutes);

/**
 * The band the verdict is read from: dark in both themes, right under the
 * sky, with its horizon lit in the verdict's colour. Its height is reserved,
 * so nothing below moves as the verdict changes.
 */
function Band({
  tone,
  compact,
  children,
}: {
  tone?: Verdict;
  compact: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`relative isolate bg-deck px-5 py-4 text-deck-ink forced-color-adjust-none sm:px-7 ${compact ? "min-h-[214px] sm:min-h-[176px]" : "min-h-[404px] sm:min-h-[248px]"}`}
      data-testid="reading"
    >
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[3px] bg-current shadow-[0_0_28px_5px_currentColor] transition-colors duration-200 ${tone ? ink[tone] : "text-white/20 shadow-none"}`}
      />
      {children}
    </div>
  );
}

/**
 * The verdict for screen readers: one sentence, in a status region that is
 * there before the first answer, so every answer is announced. The band
 * itself stays silent. It can take focus, for when a button in it goes away.
 */
export function SpokenVerdict({ check, waiting }: { check?: ShiftCheck; waiting: boolean }) {
  const t = useTranslations("Check");
  const f = useFormat();
  const ts = useTranslations("Shift");
  const words = useVerdictWords();
  let text = "";
  if (check) {
    const { verdict, title, body, closest, next } = words(check);
    const more = [verdict === "overlap" ? ts("overlapFix") : body, closest, next]
      .filter(Boolean)
      .join(" ");
    text = more ? t("spoken", { title, body: more }) : title;
    if (verdict !== "overlap" && check.maxSafeMinutes > 0)
      text = t("spokenMax", {
        text,
        label: t("maxSafe"),
        time: f.duration(check.maxSafeMinutes),
      });
  } else if (!waiting) text = t("incomplete");
  return (
    <p id="spoken-verdict" role="status" tabIndex={-1} className="sr-only">
      {text}
    </p>
  );
}

function useVerdictWords() {
  const t = useTranslations("Check");
  const f = useFormat();
  return (check: ShiftCheck) => {
    const verdict = verdictOf(check);
    const worst = bySeverity(check.issues)[0];
    const title = {
      safe: t("safeTitle"),
      caution: t("cautionTitle"),
      over: t("overTitle"),
      overlap: t("overlapTitle"),
    }[verdict];
    let body: string | null = null;
    if (verdict === "safe") body = t("safeBody");
    else if (verdict === "caution" && worst)
      body = t("cautionBody", { time: f.duration(worst.intoBufferMinutes) });
    else if (verdict === "over" && worst) {
      body =
        worst.rule === "vacation_daily_cap" && worst.date
          ? t("overBodyDay", {
              time: f.duration(worst.overByMinutes),
              date: f.date(worst.date, "weekday"),
            })
          : t("overBody", {
              time: f.duration(worst.overByMinutes),
              range: f.range(worst.windowStart ?? "", worst.windowEnd ?? ""),
            });
    }
    // A yes names the limit it comes closest to; a no, the next day it would be one.
    const { windowStart, windowEnd, meter } = check.tightest;
    const figures = {
      used: f.duration(meter.usedMinutes),
      cap: f.duration(meter.capMinutes),
    };
    const yes = verdict === "safe" || verdict === "caution";
    const closest = !yes
      ? null
      : meter.rule === "vacation_daily_cap" && meter.date
        ? t("closestDay", { ...figures, date: f.date(meter.date, "weekday") })
        : t("closest", { ...figures, range: f.rangeShort(windowStart, windowEnd) });
    const next = yes
      ? null
      : check.nextSafeDate
        ? t("nextSafeSpoken", { date: f.date(check.nextSafeDate, "weekday") })
        : t("nextSafeNone");
    return { verdict, title, body, worst, closest, next };
  };
}

/** The word, its icon and what it means. */
function Word({
  tone,
  title,
  large = false,
  children,
}: {
  tone: Verdict;
  title: string;
  large?: boolean;
  children?: ReactNode;
}) {
  const Icon = icons[tone];
  return (
    <div key={tone} className="animate-fade min-w-0">
      <p
        className={`flex items-center gap-2.5 font-extrabold tracking-[-0.02em] ${ink[tone]} ${large ? "text-[1.75rem] leading-9 sm:text-[2rem]" : "text-xl leading-7"}`}
      >
        <Icon
          className={`shrink-0 ${large ? "size-7" : "size-[22px]"}`}
          strokeWidth={2.4}
          aria-hidden="true"
        />
        {title}
      </p>
      {children}
    </div>
  );
}

/** While there is no verdict yet: the same band, waiting. */
export function CheckPending({
  loading,
  error,
  compact = false,
}: {
  loading: boolean;
  error?: unknown;
  compact?: boolean;
}) {
  const t = useTranslations("Check");
  const te = useTranslations("Errors");
  if (error) {
    return (
      <Band compact={compact}>
        <div role="alert">
          <p className="flex items-center gap-2.5 text-xl leading-7 font-bold">
            <WifiOff className="size-[22px] shrink-0" aria-hidden="true" />
            {t("failed")}
          </p>
          <p className="mt-1.5 text-sm text-deck-muted">
            {error instanceof TypeError
              ? te("network")
              : error instanceof ApiError && error.status < 500
                ? error.message
                : te("server")}
          </p>
        </div>
      </Band>
    );
  }
  return (
    <Band compact={compact}>
      {loading ? (
        <div>
          <p
            className={`flex items-center gap-2.5 font-extrabold tracking-[-0.02em] text-deck-muted ${compact ? "text-xl leading-7" : "text-[1.75rem] leading-9 sm:text-[2rem]"}`}
          >
            <CircleDashed
              className={`shrink-0 ${compact ? "size-[22px]" : "size-7"}`}
              strokeWidth={2.4}
              aria-hidden="true"
            />
            {t("checking")}
          </p>
          <div aria-hidden="true">
            <div className="skeleton mt-3 h-4 w-72 max-w-full rounded-md bg-white/12!" />
            {!compact ? <div className="skeleton mt-8 h-12 w-56 rounded-lg bg-white/12!" /> : null}
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-2.5 text-deck-muted">
          <CircleDashed className="size-5 shrink-0" aria-hidden="true" />
          {t("incomplete")}
        </p>
      )}
    </Band>
  );
}

/** The server refused the save because another shift is already there. */
export function ConflictReading({
  conflicts,
  jobs,
}: {
  conflicts: ShiftConflict[];
  jobs: Job[] | undefined;
}) {
  const t = useTranslations("Shift");
  return (
    <Band tone="overlap" compact>
      <div role="alert">
        <Word tone="overlap" title={t("overlapTitle")}>
          <OverlapList overlaps={conflicts} jobs={jobs} />
          <p className="mt-1.5 text-sm text-deck-muted">{t("overlapFix")}</p>
        </Word>
      </div>
    </Band>
  );
}

/**
 * The answer to "Can I take this shift?": the verdict, the max safe length
 * (recommended), the legal max (labelled risky), and, unless `compact`, the
 * busiest week before and after and every limit the shift touches. A yes names
 * the limit it comes closest to; a no offers the next day the same times are
 * safe. All numbers come from the API's rules engine.
 */
export function CheckResult({
  check,
  jobs,
  compact = false,
  action,
  onDate,
}: {
  check: ShiftCheck;
  jobs?: Job[];
  compact?: boolean;
  /** Moves the same times to the next day on which they are safe. */
  onDate?: (date: string) => void;
  /** Sits with the max safe length. */
  action?: ReactNode;
}) {
  const t = useTranslations("Check");
  const ts = useTranslations("Shift");
  const f = useFormat();
  const { verdict, title, body, worst, closest, next } = useVerdictWords()(check);
  const safeDate = check.nextSafeDate;
  const later = !next ? null : safeDate && onDate ? (
    <Button
      variant="skyGhost"
      className="max-sm:w-full"
      onClick={() => {
        onDate(safeDate);
        // This button goes with the old answer: wait by the new one.
        land(document.getElementById("spoken-verdict"));
      }}
    >
      <CalendarCheck2 className="size-4" aria-hidden="true" />
      {t("nextSafe", { date: f.date(safeDate, "weekday") })}
    </Button>
  ) : (
    <p className="text-sm text-deck-muted">{next}</p>
  );

  if (verdict === "overlap") {
    return (
      <div>
        <Band tone="overlap" compact={compact}>
          <Word tone="overlap" title={title} large={!compact}>
            <OverlapList overlaps={check.overlaps} jobs={jobs} />
            <p className="mt-1.5 text-sm text-deck-muted">{ts("overlapFix")}</p>
          </Word>
          <div className="mt-3">{later}</div>
        </Band>
      </div>
    );
  }

  const none = check.maxSafeMinutes <= 0;
  const { h, m } = splitMinutes(check.maxSafeMinutes);
  const legal = (
    <p className="mt-2 text-xs leading-5 text-deck-muted">
      <span className="block">{t("legalMax", { time: f.duration(check.legalMaxMinutes) })}</span>
      {!compact && check.legalMaxMinutes > 0 ? (
        <span className="block text-deck-caution">{t("legalMaxNote")}</span>
      ) : null}
    </p>
  );

  return (
    <div>
      <Band tone={verdict} compact={compact}>
        <div
          className={`grid gap-x-8 ${compact ? "gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto]" : "gap-y-3 sm:grid-cols-[minmax(0,1fr)_232px]"}`}
        >
          <Word tone={verdict} title={title} large={!compact}>
            {body ? (
              <p className={`mt-1.5 text-pretty ${compact ? "text-sm" : ""}`}>{body}</p>
            ) : null}
            {closest ? <p className="mt-1 text-sm text-pretty text-deck-muted">{closest}</p> : null}
            {verdict === "over" && worst?.preExisting ? (
              <p className="mt-1 text-sm text-deck-muted">{t("preExisting")}</p>
            ) : null}
            {!compact ? (
              <p className="mt-1.5 text-sm text-deck-muted">
                {t("proposed", { time: f.duration(check.proposedMinutes) })}
              </p>
            ) : null}
          </Word>
          {compact ? (
            <div className="flex items-baseline justify-between gap-3 border-t border-white/14 pt-2 sm:block sm:border-t-0 sm:pt-0 sm:text-right">
              <p className="text-sm text-deck-muted">{none ? t("maxSafeNone") : t("maxSafe")}</p>
              {none ? null : (
                <p className="text-xl font-bold tabular-nums sm:mt-0.5">
                  {f.duration(check.maxSafeMinutes)}
                </p>
              )}
              <div className="max-sm:hidden">{legal}</div>
            </div>
          ) : (
            <div className="border-t border-white/14 pt-3.5 sm:row-span-2 sm:border-t-0 sm:pt-1">
              <p className="mb-2.5 text-sm text-deck-muted">
                {none ? t("maxSafeNone") : t("maxSafe")}
              </p>
              <div className={none ? "text-deck-over" : "text-deck-ok"}>
                <DotDigits
                  text={t("led", { h, m: String(m).padStart(2, "0") })}
                  className="h-10! w-auto"
                />
                {none ? null : <span className="sr-only">{f.duration(check.maxSafeMinutes)}</span>}
              </div>
              {legal}
            </div>
          )}
          {action || later ? (
            <div className="flex flex-wrap items-center gap-2 sm:col-start-1 sm:row-start-2 sm:self-end">
              {action}
              {later}
            </div>
          ) : null}
        </div>
      </Band>
      {!compact ? <Impact check={check} /> : null}
    </div>
  );
}

/** The 7-day limit a window is closest to (a vacation day's own cap is not one). */
function weekCap(w: Window): number | undefined {
  const caps = w.caps
    .filter((c) => c.rule !== "vacation_daily_cap")
    .sort((a, b) => a.remainingMinutes - b.remainingMinutes);
  const m = caps[0] ?? (w.binding.rule === "vacation_daily_cap" ? undefined : w.binding);
  return m?.capMinutes;
}

const SHOWN = 3;

/** What the shift does to the busiest week, drawn against its limit, and every limit it touches. */
function Impact({ check }: { check: ShiftCheck }) {
  const t = useTranslations("Check");
  const f = useFormat();
  const { busiestBefore, busiestAfter: after } = check;
  const before = Math.min(busiestBefore.totalMinutes, after.totalMinutes);
  const cap = weekCap(after);
  const full = Math.max(cap ?? 0, after.totalMinutes, 1) * 1.12;
  const x = (minutes: number) => `${Math.min(100, (minutes / full) * 100)}%`;
  const issues = bySeverity(check.issues);

  const line = (i: ShiftIssue) => {
    const figures = {
      rule: f.rule(i.rule, i.capMinutes),
      used: f.duration(i.usedMinutes),
      cap: f.duration(i.capMinutes),
    };
    return i.rule === "vacation_daily_cap" && i.date
      ? t("issueDay", { ...figures, date: f.date(i.date, "weekday") })
      : t("issue", { ...figures, range: f.range(i.windowStart ?? "", i.windowEnd ?? "") });
  };
  const row = (i: ShiftIssue, n: number) => (
    <li key={n} className="flex items-start gap-2.5">
      <span
        className={`mt-[7px] size-2 shrink-0 ${i.status === "over" ? "bg-over" : "rounded-full bg-caution-mark"}`}
        aria-hidden="true"
      />
      {line(i)}
    </li>
  );

  return (
    <div className="grid gap-5 px-5 pt-5 sm:px-7">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 className="text-sm font-semibold">{t("whatIf")}</h3>
          <p className="text-sm text-muted">{f.range(after.start, after.end)}</p>
        </div>
        <p className="mt-1 text-2xl font-bold tracking-[-0.01em] tabular-nums">
          {t("whatIfValue", {
            before: f.duration(busiestBefore.totalMinutes),
            after: f.duration(after.totalMinutes),
          })}
        </p>
        <div aria-hidden="true" className="relative mt-2.5 pb-6">
          <div className="relative h-3.5 overflow-hidden rounded-full bg-surface">
            <span className="absolute inset-y-0 left-0 bg-muted/55" style={{ width: x(before) }} />
            {cap && before > cap ? (
              <span
                className="absolute inset-y-0 bg-over/60"
                style={{ left: x(cap), width: x(before - cap) }}
              />
            ) : null}
            <span
              className={`absolute inset-y-0 ${statusBg[after.status]}`}
              style={{ left: x(before), width: x(after.totalMinutes - before) }}
            />
          </div>
          {cap ? (
            <span
              className="absolute -top-1 h-[22px] w-0.5 -translate-x-1/2 rounded-full bg-foreground"
              style={{ left: x(cap) }}
            >
              <span className="absolute top-6 left-1/2 -translate-x-1/2 text-xs font-medium whitespace-nowrap">
                {t("limitMark", { cap: f.duration(cap) })}
              </span>
            </span>
          ) : null}
        </div>
      </div>
      {issues.length ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t("issuesTitle")}</h3>
          <ul className="space-y-1.5 text-sm">{issues.slice(0, SHOWN).map(row)}</ul>
          {issues.length > SHOWN ? (
            <details className="text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent-strong">
                {t("issuesMore", { count: issues.length - SHOWN })}
              </summary>
              <ul className="space-y-1.5">{issues.slice(SHOWN).map(row)}</ul>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
