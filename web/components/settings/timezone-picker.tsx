"use client";

import { Check, Globe2, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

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
  const [query, setQuery] = useState("");
  const zones = useMemo(
    () => allTimeZones().map((z) => ({ zone: z, offset: zoneOffset(z, locale) })),
    [locale],
  );
  const shown = zones.filter((z) => matchZone(z.zone, z.offset, query)).slice(0, 80);

  return (
    <div className="grid gap-3">
      <label className="relative block">
        <span className="sr-only">{t("timezoneSearch")}</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("timezoneSearch")}
          className="min-h-11 w-full rounded-xl border border-border bg-card pr-3 pl-9 text-base focus:border-accent focus:outline-none"
        />
      </label>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t("timezoneNoMatch", { query })}</p>
      ) : (
        <ul className="grid gap-1" aria-label={t("timezoneTitle")}>
          {shown.map(({ zone, offset }) => (
            <li key={zone}>
              <Button
                variant={zone === value ? "secondary" : "ghost"}
                className="w-full justify-start font-medium"
                aria-current={zone === value ? "true" : undefined}
                onClick={() => onSelect(zone)}
              >
                <Globe2 className="size-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-left">
                  {zone.replaceAll("_", " ")}
                </span>
                <span className="text-xs font-normal text-muted tabular-nums">{offset}</span>
                {zone === value ? (
                  <Check className="size-4 text-accent" aria-hidden="true" />
                ) : null}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
