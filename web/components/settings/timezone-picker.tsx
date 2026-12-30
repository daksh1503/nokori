"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { TextField } from "@/components/ui/field";
import { SlipButton } from "@/components/ui/panel";
import type { User } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

import { Refused, SavedNote, SettingBox } from "./box-parts";
import { usePickedFocus } from "./use-picked-focus";
import { useSaving } from "./use-saving";
import {
  allTimeZones,
  findZones,
  isSameZone,
  zoneCountry,
  zoneName,
  zoneOffset,
} from "./zone-search";

export { allTimeZones, matchZone, zoneOffset } from "./zone-search";

/** More rows than this help nobody; the search finds the rest. */
const MOST_SHOWN = 30;

/** The searchable time-zone list (SPEC §12.13). The one in use stands first. */
export function TimezoneBox({ user, onClose }: { user: User; onClose: () => void }) {
  const t = useTranslations("Settings");
  const locale = useLocale();
  const api = useApi();
  const cache = useCache();
  const saving = useSaving();
  const { box, focusPicked } = usePickedFocus<HTMLUListElement>();
  const [query, setQuery] = useState("");
  const zones = useMemo(
    () =>
      allTimeZones().map((zone) => ({
        zone,
        offset: zoneOffset(zone, locale),
        country: zoneCountry(zone, locale),
      })),
    [locale],
  );
  const isInUse = (zone: string) => isSameZone(zone, user.timezone);
  const found = findZones(zones, query);
  // Without a search the one in use stands first.
  const matches = query.trim()
    ? found
    : [...found.filter((z) => isInUse(z.zone)), ...found.filter((z) => !isInUse(z.zone))];
  const shown = matches.slice(0, MOST_SHOWN);

  const pick = (zone: string) => {
    if (saving.busy || isInUse(zone)) return;
    const done = saving.run(async () => {
      const me = await api.updateMe({ timezone: zone });
      cache.update<User>("me", () => me);
      // Every date and time is shown in the new zone: load them all again.
      cache.invalidate("shifts", "status", "calendar");
    });
    void done.then((isSaved) => isSaved && focusPicked());
  };

  return (
    <SettingBox title={t("timezoneTitle")} description={t("timezoneBody")} onClose={onClose}>
      <TextField
        type="search"
        label={t("timezoneSearch")}
        hint={t("timezoneSearchHint")}
        autoComplete="off"
        value={query}
        onChange={(e) => {
          saving.touch();
          setQuery(e.target.value);
        }}
      />
      <SavedNote show={saving.saved} />
      <Refused>{saving.elsewhere()}</Refused>
      {shown.length === 0 ? (
        <p role="status">{t("timezoneNoMatch", { query })}</p>
      ) : (
        <ul ref={box} className="flex flex-col gap-1" aria-label={t("timezoneTitle")}>
          {shown.map(({ zone, offset, country }) => (
            <li key={zone}>
              <SlipButton
                icon={isInUse(zone) ? "check" : null}
                aria-pressed={isInUse(zone)}
                onClick={() => pick(zone)}
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="min-w-0 font-bold wrap-anywhere">{zoneName(zone)}</span>{" "}
                  <span className="text-tight">{offset}</span>
                </span>{" "}
                {country ? <span className="block text-tight">{country}</span> : null}
              </SlipButton>
            </li>
          ))}
        </ul>
      )}
      {matches.length > shown.length ? (
        <p>{t("timezoneMore", { count: matches.length - shown.length })}</p>
      ) : null}
    </SettingBox>
  );
}
