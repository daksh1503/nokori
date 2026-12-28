import { describe, expect, it } from "vitest";

import { formatDateRange } from "@/lib/format";

const plain = (s: string) => s.replace(/\u00a0/g, " ");

describe("formatDateRange", () => {
  it.each([
    ["one month", "2027-01-04", "2027-01-10", "4–10 Jan"],
    ["two months", "2026-11-28", "2026-12-04", "28 Nov–4 Dec"],
    ["two years, without the years", "2026-12-30", "2027-01-05", "30 Dec–5 Jan"],
  ])("%s", (_, from, to, want) => {
    expect(plain(formatDateRange("en", from, to))).toBe(want);
  });
  it("never breaks over two lines", () => {
    expect(formatDateRange("en", "2026-12-30", "2027-01-05")).not.toContain(" ");
  });
});
