import { describe, expect, it } from "vitest";

import { clockAt } from "@/lib/clock";

describe("clockAt", () => {
  const at = Date.parse("2026-12-27T15:00:00Z");
  it.each([
    ["Asia/Tokyo", "00:00", 0],
    ["America/New_York", "10:00", 600],
    ["Asia/Kathmandu", "20:45", 1245],
  ])("gives the time in %s", (zone, time, minute) => {
    expect(clockAt(at, zone)).toEqual({ now: at, time, minute });
  });
  it("ends the day at 23:59, never 24:00", () => {
    expect(clockAt(at - 60_000, "Asia/Tokyo")).toMatchObject({ time: "23:59", minute: 1439 });
  });
});
