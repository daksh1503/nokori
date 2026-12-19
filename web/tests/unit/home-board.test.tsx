import { act, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Flap } from "@/components/flap";
import { SignalBox } from "@/components/signals";
import { WeekDial } from "@/components/week-dial";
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

const station = (i: number, used: number): OutlookDay => {
  const date = addDays("2026-12-25", i * 7);
  return {
    date,
    kind: "class",
    minutes: 0,
    windowStart: addDays(date, -6),
    window: meter(used),
    binding: meter(used),
  };
};

describe("SignalBox", () => {
  it("has a link per week, named with the total and the room left", () => {
    wrap(
      <SignalBox stations={[1410, 1590, 1681, 0].map((u, i) => station(i, u))} animate={false} />,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(4);
    expect(links[0]).toHaveAccessibleName(/^Dec 19\s–\s25: 23h 30m of 28h\. 4h 30m to spare$/);
    expect(links[1]).toHaveAccessibleName(/26h 30m of 28h\. 1h 30m left, inside your buffer/);
    expect(links[2]).toHaveAccessibleName(/28h 1m of 28h\. 1m over/);
  });

  it("says each signal's status in words, not only with colour", () => {
    wrap(<SignalBox stations={[600, 1590, 1681].map((u, i) => station(i, u))} animate={false} />);
    const words = screen.getAllByText(/^(Clear|Tight|Over)$/).map((e) => e.textContent);
    expect(words).toEqual(["Clear", "Tight", "Over"]);
  });

  it("stops the train before the first red signal, or parks it at the end", () => {
    const train = (c: HTMLElement) =>
      c.querySelector<HTMLElement>("[style*='rail-top']")!.style.left;

    const red = wrap(
      <SignalBox stations={[600, 1681, 600, 1700].map((u, i) => station(i, u))} animate={false} />,
    );
    expect(train(red.container)).toContain("* 0.375");
    red.unmount();

    const clear = wrap(
      <SignalBox stations={[600, 1680, 1590, 0].map((u, i) => station(i, u))} animate={false} />,
    );
    expect(train(clear.container)).toBe("calc(100% - var(--train-w) - 13px)");
  });

  it("shines the headlight only on a red signal", () => {
    const beam = (c: HTMLElement) => c.querySelectorAll("path[fill='url(#beam)']").length;
    const red = wrap(
      <SignalBox stations={[600, 1681].map((u, i) => station(i, u))} animate={false} />,
    );
    expect(beam(red.container)).toBe(1);
    red.unmount();
    const clear = wrap(
      <SignalBox stations={[600, 1680].map((u, i) => station(i, u))} animate={false} />,
    );
    expect(beam(clear.container)).toBe(0);
  });

  it("labels each signal with its 7 days and starts the track at today", () => {
    wrap(<SignalBox stations={[600, 1590].map((u, i) => station(i, u))} animate={false} />);
    expect(screen.getByText(/^Dec 19\s–\s25$/)).toBeInTheDocument();
    expect(screen.getByText(/^Dec 26\s–\sJan 1$/)).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  it("names the day, not the week, when a vacation day's cap is the problem", () => {
    const day: OutlookDay = {
      ...station(0, 600),
      binding: {
        rule: "vacation_daily_cap",
        date: "2026-12-22",
        capMinutes: 480,
        usedMinutes: 481,
        remainingMinutes: -1,
        bufferLeftMinutes: -91,
        status: "over",
      },
    };
    wrap(<SignalBox stations={[day]} animate={false} />);
    expect(screen.getByText("Tue, Dec 22")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAccessibleName(
      /Tue, Dec 22 is over the 8h daily limit by 1m/,
    );
  });
});

describe("Flap", () => {
  afterEach(() => vi.useRealTimers());

  it("shows the text straight away when not animating", () => {
    const { container } = wrap(<Flap text="4h 30m" animate={false} />);
    expect(container.textContent).toBe("4h30m");
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("flips through digits and lands on the text", () => {
    vi.useFakeTimers();
    const { container } = wrap(<Flap text="1h" animate />);
    expect(container.textContent).not.toBe("1h");
    act(() => vi.advanceTimersByTime(3000));
    expect(container.textContent).toBe("1h");
  });
});

describe("WeekDial", () => {
  const days: DayStatus[] = Array.from({ length: 7 }, (_, i) => ({
    date: addDays("2026-12-19", i),
    kind: "class",
    minutes: i === 0 ? 300 : 0,
    status: "ok",
  }));
  const job: Job = {
    id: "j1",
    name: "Konbini",
    color: "#0F766E",
    archived: false,
    branches: [],
    createdAt: "",
  } as unknown as Job;
  const shift = {
    id: "s1",
    jobId: "j1",
    date: "2026-12-19",
    start: "17:00",
    end: "22:00",
    endsNextDay: false,
  } as Shift;

  it("links each of the 7 days and shows the hours booked from the API", () => {
    wrap(
      <WeekDial
        days={days}
        shifts={[shift]}
        jobs={[job]}
        booked={1410}
        timeZone="Asia/Tokyo"
        animate={false}
      />,
    );
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("link")).toHaveLength(7);
    expect(within(list).getAllByRole("link")[0]).toHaveTextContent(/Today\s*5h/);
    expect(screen.getByText("23h 30m")).toBeVisible();
    expect(screen.getByText("booked, next 7 days")).toBeVisible();
    expect(screen.getByText("1 shift")).toBeVisible();
  });

  it("never claims room to spare: the board's Room today owns that", () => {
    wrap(
      <WeekDial
        days={days}
        shifts={[]}
        jobs={[job]}
        booked={0}
        timeZone="Asia/Tokyo"
        animate={false}
      />,
    );
    expect(screen.getByText("No shifts")).toBeVisible();
    expect(screen.queryByText(/spare|left|over/)).toBeNull();
  });

  it("draws one arc per shift and hides the drawing from assistive technology", () => {
    const { container } = wrap(
      <WeekDial
        days={days}
        shifts={[shift]}
        jobs={[job]}
        booked={1681}
        timeZone="Asia/Tokyo"
        animate={false}
      />,
    );
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg.querySelectorAll("path[stroke='#0F766E']")).toHaveLength(1);
  });
});
