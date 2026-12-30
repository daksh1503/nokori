import { MODERN_NAMES, ZONE_PLACES, type ZonePlace } from "./zone-places";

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

const modern = (zone: string): string => MODERN_NAMES[zone] ?? zone;

/** One zone may have an old and a new name; the account may hold either. */
export const isSameZone = (a: string, b: string): boolean => modern(a) === modern(b);

/** "America/New York", "Asia/Kathmandu": the name of today, as people write it. */
export const zoneName = (zone: string): string => modern(zone).replaceAll("_", " ");

const placeOf = new Map(ZONE_PLACES.map((p, order) => [p.zone, { ...p, order }]));

/** The country of a zone in the language of the page, where we know it. */
export function zoneCountry(zone: string, locale: string): string {
  const region = placeOf.get(modern(zone))?.region;
  return region ? regionName(region, locale) : "";
}

function regionName(region: string, locale: string): string {
  try {
    return new Intl.DisplayNames(locale, { type: "region" }).of(region) ?? "";
  } catch {
    return "";
  }
}

/** Small letters without accents; "_", "/" and the like become spaces. */
const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .replace(/[^\p{L}\p{N}+:-]+/gu, " ")
    .trim();

/** Matches "tokyo", "new york", "gmt+9" against a zone and its offset. */
export function matchZone(zone: string, offset: string, query: string): boolean {
  const q = plain(query);
  return [zone, modern(zone), offset].some((name) => plain(name).includes(q));
}

export type ZoneEntry = { zone: string; offset: string; country: string };

const cityOf = (zone: string): string => zone.slice(zone.lastIndexOf("/") + 1);

/** 0 the very name, 1 its beginning, 2 a word in it, 3 any part of the zone; null no match. */
function closeness(entry: ZoneEntry, place: ZonePlace | undefined, query: string): number | null {
  const q = plain(query);
  const names = [cityOf(modern(entry.zone)), entry.country, ...(place?.words ?? [])].map(plain);
  if (names.includes(q)) return 0;
  if (names.some((n) => n.startsWith(q))) return 1;
  if (names.some((n) => n.includes(` ${q}`))) return 2;
  return matchZone(entry.zone, entry.offset, query) ? 3 : null;
}

/** The zones for a city, a country or an offset, the best match first. */
export function findZones(entries: readonly ZoneEntry[], query: string): ZoneEntry[] {
  if (plain(query) === "") return [...entries];
  return entries
    .flatMap((entry) => {
      const place = placeOf.get(modern(entry.zone));
      const rank = closeness(entry, place, query);
      return rank === null ? [] : [{ entry, rank, order: place?.order ?? ZONE_PLACES.length }];
    })
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((found) => found.entry);
}
