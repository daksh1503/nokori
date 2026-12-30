import { describe, expect, it } from "vitest";

import { MODERN_NAMES, ZONE_PLACES } from "@/components/settings/zone-places";
import {
  allTimeZones,
  findZones,
  isSameZone,
  zoneCountry,
  zoneName,
  zoneOffset,
} from "@/components/settings/zone-search";

const entries = allTimeZones().map((zone) => ({
  zone,
  offset: zoneOffset(zone, "en"),
  country: zoneCountry(zone, "en"),
}));
const best = (query: string) => {
  const first = findZones(entries, query)[0];
  return first ? zoneName(first.zone) : null;
};

describe("the time zones", () => {
  it("begin with Asia/Tokyo and have the common ones, each once", () => {
    const zones = allTimeZones();
    expect(zones[0]).toBe("Asia/Tokyo");
    expect(zones).toEqual(expect.arrayContaining(["Europe/London", "America/New_York", "UTC"]));
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("have an offset, also one that is no whole hour", () => {
    expect(zoneOffset("Asia/Tokyo", "en")).toBe("GMT+9");
    expect(zoneOffset("Asia/Kathmandu", "en")).toBe("GMT+5:45");
    expect(zoneOffset("Not/AZone", "en")).toBe("");
  });
});

describe("the time zone search", () => {
  it.each([
    ["China", "Asia/Shanghai"],
    ["Beijing", "Asia/Shanghai"],
    ["Vietnam", "Asia/Ho Chi Minh"],
    ["Hanoi", "Asia/Ho Chi Minh"],
    ["Hà Nội", "Asia/Ho Chi Minh"],
    ["Ho Chi Minh", "Asia/Ho Chi Minh"],
    ["Đà Nẵng", "Asia/Ho Chi Minh"],
    ["Nepal", "Asia/Kathmandu"],
    ["Kathmandu", "Asia/Kathmandu"],
    ["Korea", "Asia/Seoul"],
    ["Seoul", "Asia/Seoul"],
    ["Taiwan", "Asia/Taipei"],
    ["Indonesia", "Asia/Jakarta"],
    ["Jakarta", "Asia/Jakarta"],
    ["Myanmar", "Asia/Yangon"],
    ["Yangon", "Asia/Yangon"],
    ["Sri Lanka", "Asia/Colombo"],
    ["Colombo", "Asia/Colombo"],
    ["India", "Asia/Kolkata"],
    ["Kolkata", "Asia/Kolkata"],
    ["Delhi", "Asia/Kolkata"],
    ["Mumbai", "Asia/Kolkata"],
    ["Bangladesh", "Asia/Dhaka"],
    ["Dhaka", "Asia/Dhaka"],
    ["Mongolia", "Asia/Ulaanbaatar"],
    ["Philippines", "Asia/Manila"],
    ["Manila", "Asia/Manila"],
    ["Thailand", "Asia/Bangkok"],
    ["Bangkok", "Asia/Bangkok"],
    ["Malaysia", "Asia/Kuala Lumpur"],
    ["Uzbekistan", "Asia/Tashkent"],
    ["USA", "America/New York"],
    ["France", "Europe/Paris"],
    ["Kyiv", "Europe/Kyiv"],
    [" new  york ", "America/New York"],
    ["viet", "Asia/Ho Chi Minh"],
  ])("finds %s first in %s", (query, zone) => expect(best(query)).toBe(zone));

  it("offers every zone of a country, and still finds offsets and parts of names", () => {
    expect(findZones(entries, "USA").length).toBeGreaterThanOrEqual(6);
    expect(findZones(entries, "gmt+5:45").map((z) => zoneName(z.zone))).toEqual(["Asia/Kathmandu"]);
    expect(best("indianapolis")).toBe("America/Indiana/Indianapolis");
    expect(findZones(entries, "nowhere")).toEqual([]);
    expect(findZones(entries, " ")).toHaveLength(entries.length);
  });

  it("takes the old and the new name for one zone", () => {
    expect(isSameZone("Asia/Calcutta", "Asia/Kolkata")).toBe(true);
    expect(isSameZone("Asia/Tokyo", "Asia/Seoul")).toBe(false);
    expect(zoneCountry("Asia/Katmandu", "en")).toBe("Nepal");
  });

  it("points only to zones the computer knows", () => {
    for (const zone of [...ZONE_PLACES.map((p) => p.zone), ...Object.values(MODERN_NAMES)])
      expect(zoneOffset(zone, "en"), zone).not.toBe("");
  });
});
