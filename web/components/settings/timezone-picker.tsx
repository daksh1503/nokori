"use client";

import { Check, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Sheet } from "@/components/ui/sheet";
import { clockAt, useClock } from "@/lib/clock";
import { skyGradient } from "@/lib/sky";
import { useTheme } from "@/lib/use-theme";

/** Every IANA zone the browser knows (no library needed), Asia/Tokyo first. */
export function allTimeZones(): string[] {
  const list =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : ["Asia/Tokyo", "UTC"];
  const set = new Set(["Asia/Tokyo", ...list, "UTC"]);
  return [...set];
}

/** "GMT+9", "GMT+5:45" for a zone right now. */
export function zoneOffset(zone: string, locale: string, now = new Date()): string {
  try {
    return (
      new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "shortOffset" })
        .formatToParts(now)
        .find((p) => p.type === "timeZoneName")?.value ?? ""
    );
  } catch {
    return "";
  }
}

/** Matches "tokyo", "new york", "gmt+9" against a zone and its offset. */
export function matchZone(zone: string, offset: string, query: string): boolean {
  const q = query.trim().toLowerCase().replace(/\s+/g, "_");
  if (!q) return true;
  return zone.toLowerCase().includes(q) || offset.toLowerCase().replace(/\s+/g, "_").includes(q);
}

/** The searchable time-zone list (SPEC §12.13). */
export function TimezonePicker({
  value,
  open,
  onClose,
  onSelect,
}: {
  value: string;
  open: boolean;
  onClose: () => void;
  onSelect: (zone: string) => void;
}) {
  const t = useTranslations("Settings");
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("timezoneTitle")}
      description={t("timezoneBody")}
    >
      {open ? <ZoneList value={value} onSelect={onSelect} /> : null}
    </Sheet>
  );
}

function ZoneList({ value, onSelect }: { value: string; onSelect: (z: string) => void }) {
  const t = useTranslations("Settings");
  const locale = useLocale();
  const { now } = useClock(value);
  const theme = useTheme();
  const [query, setQuery] = useState("");
  const zones = useMemo(
    () => allTimeZones().map((z) => ({ zone: z, offset: zoneOffset(z, locale) })),
    [locale],
  );
  // The current zone first, so it is there without searching.
  const shown = zones
    .filter((z) => matchZone(z.zone, z.offset, query))
    .sort((a, b) => Number(b.zone === value) - Number(a.zone === value))
    .slice(0, 80);

  return (
    <div className="grid gap-3">
      <p role="status" className="sr-only">
        {!query.trim()
          ? ""
          : shown.length
            ? t("timezoneCount", { count: shown.length })
            : t("timezoneNoMatch", { query })}
      </p>
      <label className="sticky top-0 z-10 -mx-1 block bg-card px-1 pt-1 pb-2">
        <span className="sr-only">{t("timezoneSearch")}</span>
        <Search
          className="pointer-events-none absolute top-[calc(50%-2px)] left-5 size-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("timezoneSearch")}
          className="min-h-12 w-full rounded-xl border border-field bg-card pr-3 pl-12 text-base placeholder:text-muted focus:border-accent"
        />
      </label>
      {/* As tall as a full list, so the sheet keeps its size while searching. */}
      <div className="min-h-[50dvh]">
        {shown.length === 0 ? (
          <p className="py-10 text-center text-muted">{t("timezoneNoMatch", { query })}</p>
        ) : (
          <ul className="grid gap-0.5" aria-label={t("timezoneTitle")}>
            {shown.map(({ zone, offset }) => {
              const { minute, time } = clockAt(now, zone);
              return (
                <li key={zone}>
                  <button
                    type="button"
                    aria-current={zone === value ? "true" : undefined}
                    onClick={() => onSelect(zone)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left transition-colors duration-150 hover:bg-surface aria-[current=true]:bg-accent-soft"
                  >
                    {/* The sky there now. */}
                    <span
                      aria-hidden="true"
                      className="size-9 shrink-0 rounded-full"
                      style={{ background: skyGradient(minute, theme) }}
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {zone.replaceAll("_", " ")}
                    </span>
                    {zone === value ? (
                      <Check
                        className="size-5 shrink-0 text-accent-strong"
                        strokeWidth={3}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="shrink-0 text-right leading-tight tabular-nums">
                      <span className="block font-semibold">{time}</span>
                      <span className="block text-xs text-muted">{offset}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
