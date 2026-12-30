"use client";

import { AlertOctagon } from "lucide-react";
import { useTranslations } from "next-intl";

import { buttonClass } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { DateString, OverStretch } from "@/lib/api";
import { useFormat } from "@/lib/format";

/** Every stretch over a limit in the days on screen, with the exact days that are over by the most. */
export function OverList({
  over,
  today,
  onFix,
}: {
  over: OverStretch[];
  today: DateString;
  onFix: () => void;
}) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  if (!over.length) return null;
  return (
    <section aria-labelledby="over-title" className="mt-4 rounded-[20px] bg-card p-4 shadow-card">
      <h2 id="over-title" className="flex items-center gap-2 font-bold text-over">
        <AlertOctagon className="size-5 shrink-0" aria-hidden="true" />
        {t("overTitle")}
      </h2>
      <ul className="mt-1 divide-y divide-rule">
        {over.map((s) => {
          const oneDay = s.worstFrom === s.worstTo;
          const range = oneDay
            ? f.date(s.worstFrom, "weekday")
            : f.rangeShort(s.worstFrom, s.worstTo);
          return (
            <li
              key={s.from + s.to + s.worst.rule}
              className="flex min-h-14 items-center justify-between gap-3"
            >
              <span className="min-w-0 text-sm sm:text-base">
                <strong className="font-semibold">{range}</strong>{" "}
                {t("overItem", {
                  over: f.duration(s.worst.remainingMinutes),
                  used: f.duration(s.worst.usedMinutes),
                  cap: f.duration(s.worst.capMinutes),
                })}
              </span>
              {s.to >= today ? (
                <Link
                  href={{ pathname: "/calendar", query: { date: s.worstFrom, fix: s.worstTo } }}
                  scroll={false}
                  onClick={onFix}
                  aria-label={t("fixRange", { range })}
                  className={buttonClass("secondary", "md", "shrink-0")}
                >
                  {t("fix")}
                </Link>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
