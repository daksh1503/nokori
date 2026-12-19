"use client";

import { AlertOctagon, AlertTriangle, CalendarX2, CheckCircle2, TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";

import type { Job, ShiftCheck, ShiftIssue } from "@/lib/api";
import { useFormat } from "@/lib/format";

export type Verdict = "overlap" | "over" | "caution" | "safe";

export function verdictOf(check: ShiftCheck): Verdict {
  if (check.overlaps.length) return "overlap";
  if (!check.safe) return "over";
  if (check.issues.some((i) => i.status === "caution")) return "caution";
  return "safe";
}

const tone: Record<Verdict, string> = {
  safe: "border-transparent bg-surface text-accent-strong",
  caution: "border-transparent bg-caution-soft text-caution",
  over: "border-over/40 bg-card text-over",
  overlap: "border-over/40 bg-card text-over",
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
  overlaps: ShiftCheck["overlaps"];
  jobs: Job[] | undefined;
}) {
  const t = useTranslations("Shift");
  const tc = useTranslations("Common");
  const f = useFormat();
  return (
    <ul className="mt-2 space-y-1 text-sm text-foreground">
      {overlaps.map((o) => {
        const job = jobs?.find((j) => j.id === o.jobId);
        return (
          <li key={o.id} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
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

/** The worst issue: what goes over (or deepest into the buffer). */
function worstIssue(issues: ShiftIssue[]): ShiftIssue | undefined {
  return [...issues].sort((a, b) => a.remainingMinutes - b.remainingMinutes)[0];
}

/**
 * The full answer to "Can I take this shift?": verdict, max safe length
 * (recommended), the legal max (labelled risky), what-if busiest week and
 * every limit the shift touches. All numbers come from the API's rules engine.
 */
export function CheckResult({
  check,
  jobs,
  compact = false,
}: {
  check: ShiftCheck;
  jobs?: Job[];
  compact?: boolean;
}) {
  const t = useTranslations("Check");
  const f = useFormat();
  const verdict = verdictOf(check);
  const Icon = icons[verdict];
  const worst = worstIssue(check.issues);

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

  return (
    <div className="space-y-3" aria-live="polite">
      <div className={`rounded-2xl border p-4 ${tone[verdict]}`}>
        <p className="flex items-center gap-2 text-lg font-semibold">
          <Icon className="size-5 shrink-0" aria-hidden="true" />
          {title}
        </p>
        {verdict === "overlap" ? (
          <OverlapList overlaps={check.overlaps} jobs={jobs} />
        ) : (
          <>
            {body ? <p className="mt-1 text-sm text-foreground">{body}</p> : null}
            {verdict === "over" && worst?.preExisting ? (
              <p className="mt-1 text-sm text-foreground">{t("preExisting")}</p>
            ) : null}
            <p className="mt-1 text-sm text-muted">
              {t("proposed", { time: f.duration(check.proposedMinutes) })}
            </p>
          </>
        )}
      </div>

      {verdict !== "overlap" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-surface p-4">
            <p className="text-sm text-muted">{t("maxSafe")}</p>
            <p className="mt-1 text-3xl font-semibold text-accent tabular-nums">
              {check.maxSafeMinutes > 0 ? f.duration(check.maxSafeMinutes) : t("maxSafeNone")}
            </p>
            <p className="mt-2 text-xs text-muted">
              {t("legalMax", { time: f.duration(check.legalMaxMinutes) })}{" "}
              <span className="font-medium text-caution">{t("legalMaxNote")}</span>
            </p>
          </div>
          {!compact ? (
            <div className="rounded-2xl bg-surface p-4">
              <p className="flex items-center gap-1.5 text-sm text-muted">
                <TrendingUp className="size-4" aria-hidden="true" />
                {t("whatIf")}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {t("whatIfValue", {
                  before: f.duration(check.busiestBefore.totalMinutes),
                  after: f.duration(check.busiestAfter.totalMinutes),
                })}
              </p>
              <p className="mt-2 text-xs text-muted">
                {f.range(check.busiestAfter.start, check.busiestAfter.end)}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {!compact && check.issues.length > 0 && verdict !== "overlap" ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t("issuesTitle")}</h3>
          <ul className="space-y-1.5 text-sm">
            {check.issues.map((i, n) => (
              <li key={n} className="flex items-start gap-2">
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${i.status === "over" ? "bg-over" : "bg-caution"}`}
                  aria-hidden="true"
                />
                {i.rule === "vacation_daily_cap" && i.date
                  ? t("issueDay", {
                      rule: f.rule(i.rule, i.capMinutes),
                      used: f.duration(i.usedMinutes),
                      cap: f.duration(i.capMinutes),
                      date: f.date(i.date, "weekday"),
                    })
                  : t("issue", {
                      rule: f.rule(i.rule, i.capMinutes),
                      used: f.duration(i.usedMinutes),
                      cap: f.duration(i.capMinutes),
                      range: f.range(i.windowStart ?? "", i.windowEnd ?? ""),
                    })}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
