import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Answer } from "@/components/dashboard";
import type { DashboardStatus, Meter, OverStretch } from "@/lib/api";

import { renderWithIntl, windowOf } from "../render";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string | { query: object }; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href.query)}>{children}</a>
  ),
}));

const meter = (over: Partial<Meter>): Meter => ({
  rule: "class_window_cap",
  capMinutes: 1680,
  usedMinutes: 1740,
  remainingMinutes: -60,
  bufferLeftMinutes: -150,
  status: "over",
  ...over,
});
/** The stretch is longer than the 7 days that are over by the most. */
const week: OverStretch = {
  from: "2027-01-02",
  to: "2027-01-12",
  worst: meter({}),
  worstFrom: "2027-01-04",
  worstTo: "2027-01-10",
};
const day: OverStretch = {
  from: "2027-01-25",
  to: "2027-01-25",
  worst: meter({
    rule: "vacation_daily_cap",
    date: "2027-01-25",
    capMinutes: 480,
    usedMinutes: 540,
  }),
  worstFrom: "2027-01-25",
  worstTo: "2027-01-25",
};
const show = (over: OverStretch[]) =>
  renderWithIntl(
    <Answer
      status={
        { mode: "safe", alerts: [], over, busiest: windowOf(1000) } as unknown as DashboardStatus
      }
      shifts={[]}
      jobs={[]}
      now={0}
      today="2026-12-31"
    />,
  );

describe("over the limit, on Home", () => {
  it("names the exact days that are over by the most, and leads to them", () => {
    show([week]);
    expect(screen.getByRole("heading")).toHaveTextContent("1 week goes over the limit.");
    expect(screen.getByText(/^Jan 4 – 10 is 1h over\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Fix Jan 4\s–\s10$/ })).toHaveAttribute(
      "href",
      JSON.stringify({ date: "2027-01-04", fix: "2027-01-10" }),
    );
  });

  it("names every other stretch too, and does not call a vacation day a week", () => {
    show([week, day]);
    expect(screen.getByRole("heading")).toHaveTextContent("1 week goes over the limit.");
    expect(screen.getByText(/Also over: Mon, Jan 25 by 1h\.$/)).toBeInTheDocument();
  });

  it("names a vacation day over its own limit", () => {
    show([day]);
    expect(screen.getByRole("heading")).toHaveTextContent("1 vacation day goes over its limit.");
    expect(screen.getByRole("link", { name: "Fix Mon, Jan 25" })).toBeInTheDocument();
  });
});
