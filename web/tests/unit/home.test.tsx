import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DotDigits, litDots } from "@/components/dot-digits";
import { NextDays } from "@/components/home/next-days";
import { RollingWindow } from "@/components/home/rolling-window";
import type { DayStatus, Job, Meter, OutlookDay, Shift, Status } from "@/lib/api";
import { addDays } from "@/lib/dates";
import messages from "@/messages/en.json";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: { href: unknown } & Record<string, unknown>) => (
    <a {...props} href={typeof href === "string" ? href : "#"} />
  ),
}));

const wrap = (ui: ReactElement) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      {ui}
    </NextIntlClientProvider>,
  );

const meter = (used: number): Meter => {
  const remaining = 1680 - used;
  const status: Status = remaining < 0 ? "over" : remaining <= 90 ? "caution" : "ok";
  return {
    rule: "class_window_cap",
    capMinutes: 1680,
    usedMinutes: used,
    remainingMinutes: remaining,
    bufferLeftMinutes: remaining - 90,
    status,
  };
};
/** 28 days; the 4 weeks end on days 6, 13, 20 and 27 or on their worst day. */
const outlook = (used: (i: number) => number): OutlookDay[] =>
  Array.from({ length: 28 }, (_, i) => {
    const date = addDays("2026-12-28", i);
    return {
      date,
      kind: "class",
      minutes: 0,
      windowStart: addDays(date, -6),
      window: meter(used(i)),
      binding: meter(used(i)),
    };
  });
const weekly = (...w: number[]) => outlook((i) => w[Math.floor(i / 7)]!);
const jobs = [{ id: "j1", name: "Konbini", color: "#0F766E" }] as Job[];

describe("RollingWindow", () => {
  const show = (days: OutlookDay[], intro = false) =>
    wrap(<RollingWindow outlook={days} shifts={[]} jobs={jobs} minute={600} intro={intro} />);

  it("has a link per week, named with the total and the room left", () => {
    show(weekly(1410, 1590, 1681, 1680));
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(4);
    expect(links[0]).toHaveAccessibleName(/: 23h 30m of 28h\. 4h 30m to spare$/);
    expect(links[1]).toHaveAccessibleName(/26h 30m of 28h\. 1h 30m left, inside your buffer/);
    expect(links[2]).toHaveAccessibleName(/28h 1m of 28h\. 1m over/);
    expect(links[3]).toHaveAccessibleName(/28h of 28h\. Exactly at the limit/);
  });

  it("says each week's status in words, not only with colour", () => {
    show(weekly(600, 1590, 1681, 1680));
    expect(screen.getAllByText(/^(Clear|Tight|Over)$/).map((e) => e.textContent)).toEqual([
      "Clear",
      "Tight",
      "Over",
      "Tight",
    ]);
  });

  it("opens on the week that is over and reads it out", () => {
    show(weekly(600, 1590, 1681, 600));
    const lens = screen.getByRole("slider", { name: "7-day window" });
    expect(lens).toHaveAttribute(
      "aria-valuetext",
      expect.stringMatching(/28h 1m of 28h, 1m over$/),
    );
  });

  it("moves a day, a week or to the ends with the keyboard, and stops there", () => {
    show(outlook((i) => i * 10));
    const lens = screen.getByRole("slider");
    const at = () => Number(lens.getAttribute("aria-valuenow"));
    const press = (key: string) => fireEvent.keyDown(lens, { key });
    press("Home");
    expect(at()).toBe(0);
    press("ArrowLeft");
    expect(at()).toBe(0);
    press("ArrowRight");
    expect(at()).toBe(1);
    expect(lens).toHaveAttribute("aria-valuetext", expect.stringContaining("10m of 28h"));
    press("PageUp");
    expect(at()).toBe(8);
    press("End");
    press("ArrowRight");
    expect(at()).toBe(27);
  });

  it("names the day, not the week, when a vacation day's cap is the problem", () => {
    const days = weekly(600, 600, 600, 600).map((d, i) =>
      i === 3
        ? {
            ...d,
            binding: {
              rule: "vacation_daily_cap" as const,
              date: "2026-12-29",
              capMinutes: 480,
              usedMinutes: 481,
              remainingMinutes: -1,
              bufferLeftMinutes: -91,
              status: "over" as const,
            },
          }
        : d,
    );
    show(days);
    expect(
      screen.getByRole("link", { name: /Tue, Dec 29 is over the 8h daily limit by 1m/ }),
    ).toBeInTheDocument();
  });

  describe("on arrival", () => {
    afterEach(() => vi.useRealTimers());

    it("rolls from today to the week that matters", () => {
      vi.useFakeTimers();
      show(weekly(600, 600, 1681, 600), true);
      const lens = screen.getByRole("slider");
      expect(lens).toHaveAttribute("aria-valuenow", "0");
      act(() => vi.advanceTimersByTime(800));
      expect(lens).toHaveAttribute("aria-valuetext", expect.stringContaining("1m over"));
    });

    it("never takes the lens away from someone already using it", () => {
      vi.useFakeTimers();
      show(weekly(600, 600, 1681, 600), true);
      const lens = screen.getByRole("slider");
      fireEvent.keyDown(lens, { key: "ArrowRight" });
      act(() => vi.advanceTimersByTime(800));
      expect(lens).toHaveAttribute("aria-valuenow", "1");
    });
  });
});

describe("DotDigits", () => {
  it("is decoration, and lights the dots of every character it is given", () => {
    const { container } = wrap(<DotDigits text="10h" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    const rows = Array.from({ length: 7 }, () => Array<string>(17).fill("."));
    for (const dot of svg.querySelectorAll("[data-on='true']"))
      rows[Math.floor(Number(dot.getAttribute("cy")))]![
        Math.floor(Number(dot.getAttribute("cx")))
      ] = "#";
    expect(rows.map((r) => r.join(""))).toEqual([
      "..#....###..#....",
      ".##...#...#.#....",
      "..#...#...#.#.##.",
      "..#...#...#.##..#",
      "..#...#...#.#...#",
      "..#...#...#.#...#",
      ".###...###..#...#",
    ]);
  });

  it("has a different shape for every digit, and none is blank", () => {
    const shapes = [..."0123456789hm"].map(litDots);
    expect(new Set(shapes.map((s) => JSON.stringify(s))).size).toBe(12);
    for (const s of shapes) expect(s.length).toBeGreaterThan(0);
    expect(litDots(" ")).toEqual([]);
  });
});

describe("NextDays", () => {
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: addDays("2026-12-28", i),
    kind: i === 6 ? "vacation" : "class",
    minutes: i === 0 ? 240 : i === 1 ? 90 : 0,
    status: i === 1 ? "over" : "ok",
  })) as DayStatus[];
  const night = {
    id: "s1",
    jobId: "j1",
    date: "2026-12-28",
    start: "20:00",
    end: "01:30",
    endsNextDay: true,
  } as Shift;

  it("links each day, with the hours and status from the API in its name", () => {
    wrap(<NextDays days={days} shifts={[night]} jobs={jobs} minute={600} />);
    const region = screen.getByRole("region", { name: "Next 7 days" });
    const rows = within(within(region).getByRole("list")).getAllByRole("link");
    expect(rows).toHaveLength(7);
    expect(rows[0]).toHaveAccessibleName(/December 28.*: 4h, /);
    expect(rows[1]).toHaveAccessibleName(/December 29.*: 1h 30m, .*over/i);
  });

  it("carries a night shift into the next day's row", () => {
    wrap(<NextDays days={days} shifts={[night]} jobs={jobs} minute={600} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("20:00–01:30");
    expect(rows[1]).toHaveTextContent("until 01:30");
    expect(rows[2]).toHaveTextContent("Free");
    expect(rows[6]).toHaveTextContent("Vacation");
  });
});
