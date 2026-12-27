"use client";

import { AlertOctagon, AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { statusBg, statusText } from "@/components/status-pill";
import { buttonClass } from "@/components/ui/button";
import type { Meter, OutlookDay } from "@/lib/api";
import { useFormat } from "@/lib/format";

const icons = { ok: CheckCircle2, caution: AlertTriangle, over: AlertOctagon };
const words = {
  over: ["fixOverTitle", "fixOverBody"],
  caution: ["fixCautionTitle", "fixCautionBody"],
  ok: ["clearTitle", "clearBody"],
  fixed: ["fixDoneTitle", "fixDoneBody"],
} as const;

/**
 * Shown when the calendar was opened from "Fix this week": follows that
 * 7-day window as shifts change (numbers come from the status endpoint, i.e.
 * the rules engine) and confirms once it is back under the limit.
 */
export function FixBanner({
  day,
  fixed,
  onClose,
}: {
  day?: OutlookDay;
  /** The window needed fixing earlier in this visit. "Fixed" is only said then. */
  fixed: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  // Hold the banner's place while the window loads, so the grid doesn't jump.
  if (!day) return <div className="skeleton mb-4 h-[72px] rounded-[20px]" aria-hidden="true" />;
  // The binding meter is the tightest rule for that window.
  const m = day.binding;
  const Icon = icons[m.status];
  const values = {
    range:
      m.rule === "vacation_daily_cap" && m.date && m.status !== "ok"
        ? f.date(m.date, "weekday")
        : f.rangeShort(day.windowStart, day.date),
    used: f.duration(m.usedMinutes),
    cap: f.duration(m.capMinutes),
    over: f.duration(-m.remainingMinutes),
    left: f.duration(m.remainingMinutes),
  };
  // Over a vacation day's own limit: the day is named, not the 7 days.
  const daily = m.rule === "vacation_daily_cap" && !!m.date;
  const [title, body] =
    daily && m.status === "over"
      ? (["fixDayTitle", "fixDayBody"] as const)
      : words[m.status === "ok" && fixed ? "fixed" : m.status];
  return (
    <div
      role="status"
      className="mb-4 flex min-h-[72px] items-center gap-3 rounded-[20px] bg-card py-3 pr-2 pl-4 shadow-card"
    >
      <Icon className={`size-6 shrink-0 ${statusText[m.status]}`} aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm leading-snug sm:text-base">
        <strong className={`font-bold ${statusText[m.status]}`}>{t(title, values)}</strong>{" "}
        <span>{t(body, values)}</span>
      </p>
      <Gauge meter={m} />
      <button
        type="button"
        onClick={onClose}
        aria-label={t("fixClose")}
        className={buttonClass("ghost", "icon", "shrink-0 text-muted")}
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Where the limit sits on the gauge, leaving room to see how far over it goes. */
const LIMIT = 0.8;

/** How full the window is against its cap; the words beside it say the same. */
function Gauge({ meter: m }: { meter: Meter }) {
  const full = m.capMinutes ? (m.usedMinutes / m.capMinutes) * LIMIT : 0;
  return (
    <span aria-hidden="true" className="relative mx-3 hidden h-8 w-52 shrink-0 lg:block">
      <span className="absolute inset-x-0 top-2.5 h-3 overflow-hidden rounded-full bg-surface">
        <span
          className={`block h-full origin-left transition-transform duration-300 ease-(--ease-out) ${statusBg[m.status]}`}
          style={{ transform: `scaleX(${Math.min(1, full)})` }}
        />
      </span>
      <span
        className="absolute inset-y-0.5 w-[3px] rounded-full bg-foreground ring-2 ring-card"
        style={{ left: `${LIMIT * 100}%` }}
      />
    </span>
  );
}
