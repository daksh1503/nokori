import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import { useNoTimeWords } from "@/components/calendar/no-time";
import type { CalendarDay } from "@/lib/api";
import { addDays } from "@/lib/dates";
import en from "@/messages/en.json";

const TODAY = "2026-12-28";

/** One letter a day: "." a past day, "0" no time left, "1" some time left. */
function wordsFor(from: string, days: string, today = TODAY) {
  const list = [...days].map((c, i): CalendarDay => {
    const date = addDays(from, i);
    const window = { minutes: 0, limitMinutes: 1680, status: "ok", rule: "weekly_cap" };
    const free = c === "1" ? 300 : 0;
    const binding = { ...window, remainingMinutes: free, bufferLeftMinutes: free };
    const left = { date, windowStart: date, windowEnd: date, binding };
    return { date, minutes: 0, kind: "class", left: c === "." ? null : left } as CalendarDay;
  });
  function Words() {
    return <p>{useNoTimeWords()(list, today)}</p>;
  }
  const view = render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Tokyo">
      <Words />
    </NextIntlClientProvider>,
  );
  const text = view.container.textContent!.replace(/\s/g, " ");
  view.unmount();
  return text;
}

describe("the days without time", () => {
  it.each([
    ["both ends are known", TODAY, "00011", "28–30 Dec"],
    ["it goes on past the last day we know", TODAY, "1100", "Wed 30 Dec and later"],
    ["it began before the first day we know", "2027-01-11", "0011", "until 12 Jan"],
    ["neither end is known", "2027-01-11", "000", "until 13 Jan and later"],
    ["it begins one day after the first one we know", "2027-01-11", "1011", "Tue 12 Jan"],
  ])("when %s", (_, from, days, range) =>
    expect(wordsFor(from, days)).toBe(`No time left for new shifts: ${range}`),
  );

  it("are not named when there are none", () => expect(wordsFor(TODAY, "111")).toBe(""));
});
