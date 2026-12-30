import { describe, expect, it, vi } from "vitest";

import { allTimeZones, matchZone, zoneOffset } from "@/components/settings/timezone-picker";

vi.mock("@/i18n/navigation", () => ({}));

describe("time zone picker", () => {
  it("lists Asia/Tokyo first and includes common zones", () => {
    const zones = allTimeZones();
    expect(zones[0]).toBe("Asia/Tokyo");
    expect(zones).toEqual(expect.arrayContaining(["Europe/London", "America/New_York", "UTC"]));
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("shows the current offset", () => {
    expect(zoneOffset("Asia/Tokyo", "en")).toBe("GMT+9");
    expect(zoneOffset("Asia/Kathmandu", "en")).toBe("GMT+5:45");
    expect(zoneOffset("Not/AZone", "en")).toBe("");
  });

  it.each([
    ["Asia/Tokyo", "GMT+9", "tokyo", true],
    ["America/New_York", "GMT-5", "new york", true],
    ["Asia/Tokyo", "GMT+9", "gmt+9", true],
    ["Europe/London", "GMT", "tokyo", false],
    ["Europe/London", "GMT", "  ", true],
  ])("matchZone(%s, %s, %j) = %s", (zone, offset, q, want) =>
    expect(matchZone(zone, offset, q)).toBe(want),
  );
});
