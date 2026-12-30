import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CalendarDay, HoursLeft, Meter, Shift } from "@/lib/api";
import {
  decidingDays,
  firstNoTime,
  isWorked,
  leftKind,
  nextWithTime,
  noTimeRuns,
  townDays,
} from "@/lib/facts";
import { useWords } from "@/lib/words";

import { renderWithIntl } from "../render";

/** A meter as the engine sends it, for 28h and a buffer of 1h 30m. */
const meter = (usedMinutes: number, extra: Partial<Meter> = {}): Meter => ({
  rule: "class_window_cap",
  capMinutes: 1680,
  usedMinutes,
  remainingMinutes: 1680 - usedMinutes,
  bufferLeftMinutes: 1590 - usedMinutes,
  status: "ok",
  ...extra,
});
const left = (date: string, m: Meter): HoursLeft => ({
  date,
  windowStart: "2026-12-25",
  windowEnd: "2026-12-31",
  binding: m,
});
const day = (date: string, used: number | null): CalendarDay => ({
  date,
  kind: "class",
  minutes: 0,
  status: "ok",
  left: used === null ? null : left(date, meter(used)),
});

describe("leftKind", () => {
  it.each([
    ["one minute before the buffer", 1589, "time"],
    ["exactly at the buffer", 1590, "none"],
    ["inside the buffer", 1620, "none"],
    ["exactly at the limit", 1680, "none"],
    ["one minute over", 1681, "over"],
  ] as const)("%s", (_, used, want) => expect(leftKind(meter(used))).toBe(want));
});

describe("firstNoTime", () => {
  it("names the run and the first day with time after it", () => {
    const days = [
      day("2026-12-27", null),
      day("2026-12-28", 1620),
      day("2026-12-29", 1740),
      day("2026-12-30", 1380),
      day("2026-12-31", 1680),
    ];
    expect(firstNoTime(days)).toMatchObject({
      from: "2026-12-28",
      to: "2026-12-29",
      again: { date: "2026-12-30" },
    });
  });
  it("starts later when today still has time", () => {
    expect(firstNoTime([day("2026-12-28", 0), day("2026-12-29", 1590)])).toEqual({
      from: "2026-12-29",
      to: "2026-12-29",
      again: null,
    });
  });
  it("is null when every day has time, and past days never count", () => {
    expect(firstNoTime([day("2026-12-27", null), day("2026-12-28", 0)])).toBeNull();
  });
  it("noTimeRuns names every run; the last one stays open when the days end inside it", () => {
    const days = [
      day("2026-12-27", null),
      day("2026-12-28", 1620),
      day("2026-12-29", 0),
      day("2026-12-30", 1620),
      day("2026-12-31", 1620),
    ];
    expect(noTimeRuns(days)).toMatchObject([
      { from: "2026-12-28", to: "2026-12-28", again: { date: "2026-12-29" } },
      { from: "2026-12-30", to: "2026-12-31", again: null },
    ]);
  });
  it("nextWithTime skips today", () => {
    const days = [day("2026-12-28", 0), day("2026-12-29", 1590), day("2026-12-30", 60)];
    expect(nextWithTime(days, "2026-12-28")?.date).toBe("2026-12-30");
  });
});

it("a vacation day's own limit is decided by that day, not by 7 days", () => {
  const m = meter(420, { rule: "vacation_daily_cap", capMinutes: 480, date: "2027-01-02" });
  expect(decidingDays(left("2027-01-02", m))).toEqual({ from: "2027-01-02", to: "2027-01-02" });
  expect(decidingDays(left("2027-01-02", meter(0)))).toEqual({
    from: "2026-12-25",
    to: "2026-12-31",
  });
});

describe("shops on the map", () => {
  const shift = (id: string, startAt: string, endAt: string): Shift =>
    ({ id, jobId: "r", date: "2026-12-28", startAt, endAt }) as Shift;
  const now = new Date("2026-12-28T13:40:00Z");
  it("a shift is worked from the minute it ends", () => {
    expect(isWorked(shift("a", "2026-12-28T08:00:00Z", "2026-12-28T13:40:00Z"), now)).toBe(true);
    expect(isWorked(shift("a", "2026-12-28T08:00:00Z", "2026-12-28T13:41:00Z"), now)).toBe(false);
  });
  it("stand in the order of the day", () => {
    const [d] = townDays(
      [day("2026-12-28", 0)],
      [
        shift("late", "2026-12-28T14:00:00Z", "2026-12-28T15:00:00Z"),
        shift("early", "2026-12-28T00:00:00Z", "2026-12-28T04:00:00Z"),
      ],
      [{ id: "r", name: " ramen", color: "#c2410c" }],
      "2026-12-28",
      now,
    );
    expect(d).toMatchObject({ today: true, past: false, room: true });
    expect(d!.shops.map((s) => [s.id, s.letter, s.done])).toEqual([
      ["early", "R", true],
      ["late", "R", false],
    ]);
  });
});

describe("the words", () => {
  function Say({ m }: { m: Meter }) {
    const w = useWords();
    const l = left("2026-12-28", m);
    return (
      <p data-testid="say">
        {[w.today(m).en, w.used(l), w.buffer(m, 90), w.legal(m), w.again(l)].join(" | ")}
      </p>
    );
  }
  const say = (m: Meter) => {
    renderWithIntl(<Say m={m} />);
    return screen
      .getByTestId("say")
      .textContent!.replace(/\u00a0/g, " ")
      .split(" | ");
  };
  it("with time left", () => {
    expect(say(meter(780)).slice(0, 3)).toEqual([
      "13h 30m left today",
      "13h of 28h used, 25–31 Dec.",
      "Your safety buffer of 1h 30m stays free.",
    ]);
  });
  it("inside the buffer: no time left, and what the law allows is called risky", () => {
    const s = say(meter(1620));
    expect(s[0]).toBe("No time left today");
    expect(s[2]).toBe("The last 1h is inside your safety buffer.");
    expect(s[3]).toMatch(/^The law allows 1h more today\. Risky:/);
    expect(s[4]).toBe("Work again from Mon 28 Dec: up to 0h.");
  });
  it("exactly at the limit and one minute over", () => {
    expect(say(meter(1680))[2]).toBe("Your safety buffer is used up.");
    document.body.innerHTML = "";
    const s = say(meter(1681));
    expect(s[0]).toBe("1m over the limit");
    expect(s[3]).toBe("The law allows nothing more today.");
  });
  it("names the day when a vacation day's limit decides", () => {
    const m = meter(480, {
      rule: "vacation_daily_cap",
      capMinutes: 480,
      date: "2027-01-02",
      remainingMinutes: 0,
      bufferLeftMinutes: -90,
    });
    expect(say(m)[1]).toBe("8h of 8h used on Sat 2 Jan, the limit for one vacation day.");
  });
  it("never gives an end to days without time when it does not know the end", () => {
    function Range() {
      const again = left("2027-01-11", meter(0));
      const known = { from: "2026-12-28", to: "2027-01-10", again };
      return (
        <p>{useWords().noTime([known, { from: "2027-02-11", to: "2027-02-14", again: null }])}</p>
      );
    }
    const { container } = renderWithIntl(<Range />);
    expect(container.textContent!.replace(/\u00a0/g, " ")).toBe(
      "No time left for new shifts: 28 Dec–10 Jan and Thu 11 Feb and later",
    );
  });
});
