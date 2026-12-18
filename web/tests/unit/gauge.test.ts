import { describe, expect, it } from "vitest";

import { splitMinutes } from "@/lib/duration";
import { angleAt, arcLength, bufferFraction, fillFraction } from "@/lib/gauge";

describe("gauge geometry", () => {
  it.each([
    [0, 0],
    [840, 0.5],
    [1680, 1], // exactly at the 28h limit: full
    [1681, 1], // one minute over: still drawn full (the label says "over")
    [-10, 0],
  ])("fillFraction(%i of 28h) = %f", (used, want) => expect(fillFraction(used, 1680)).toBe(want));

  it("puts the buffer marker at cap − buffer", () => {
    expect(bufferFraction(1680, 90)).toBeCloseTo(1590 / 1680);
    expect(bufferFraction(480, 30)).toBeCloseTo(450 / 480); // 8h vacation day
    expect(bufferFraction(0, 90)).toBe(1);
  });

  it("maps fractions onto a 270° arc starting at 135°", () => {
    expect(angleAt(0)).toBe(135);
    expect(angleAt(1)).toBe(405);
    expect(arcLength(10)).toBeCloseTo(15 * Math.PI);
  });

  it("splits minutes for labels, dropping the sign", () => {
    expect(splitMinutes(90)).toEqual({ h: 1, m: 30 });
    expect(splitMinutes(-61)).toEqual({ h: 1, m: 1 });
    expect(splitMinutes(0)).toEqual({ h: 0, m: 0 });
  });
});
