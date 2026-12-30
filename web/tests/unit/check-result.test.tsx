import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CheckResult, SpokenVerdict, verdictOf } from "@/components/check-result";
import type { Job } from "@/lib/api";

import { checkOf, renderWithIntl } from "../render";

const jobs: Job[] = [
  {
    id: "j1",
    name: "Konbini",
    color: "#0F766E",
    hourlyWageYen: 1150,
    transportYenPerShift: 0,
    payPeriodCloseDay: null,
    archived: false,
    createdAt: "",
    updatedAt: "",
  },
];

// The rolling example: 26h already worked, 28h cap, 1h 30m buffer.
describe("CheckResult", () => {
  it.each([
    [29, "safe", "Safe to take"], // one minute under the max safe length
    [30, "caution", "Legal, but tight"], // exactly the max safe length
    [120, "caution", "Legal, but tight"], // exactly at the legal limit
    [121, "over", "Not safe"], // one minute over
  ] as const)("%i minutes → %s", (minutes, verdict, title) => {
    const check = checkOf(minutes);
    expect(verdictOf(check)).toBe(verdict);
    renderWithIntl(<CheckResult check={check} jobs={jobs} />);
    expect(screen.getByText(title)).toBeInTheDocument();
  });

  it("says how far over, recommends the max safe length and labels the legal max as risky", () => {
    renderWithIntl(<CheckResult check={checkOf(121)} jobs={jobs} />);
    expect(screen.getByText("Over by 1m in Dec 15 – 21.")).toBeInTheDocument();
    expect(screen.getByText("30m")).toBeInTheDocument();
    expect(screen.getByText(/Absolute legal max: 2h/)).toBeInTheDocument();
    expect(screen.getByText("Risky: no margin if the shift runs late.")).toBeInTheDocument();
    expect(screen.getByText("26h → 28h 1m")).toBeInTheDocument();
  });

  it("at exactly the limit says how far into the buffer", () => {
    renderWithIntl(<CheckResult check={checkOf(120)} jobs={jobs} />);
    expect(screen.getByText(/It reaches 1h 30m into your safety buffer/)).toBeInTheDocument();
  });

  it("shows overlapping shifts instead of hours", () => {
    const check = checkOf(60, {
      overlaps: [{ id: "s1", jobId: "j1", date: "2026-12-19", start: "17:00", end: "22:00" }],
    });
    expect(verdictOf(check)).toBe("overlap");
    renderWithIntl(<CheckResult check={check} jobs={jobs} />);
    expect(screen.getByText("You already work then")).toBeInTheDocument();
    expect(screen.getByText("Sat, Dec 19 17:00–22:00, Konbini")).toBeInTheDocument();
    expect(screen.queryByText("Max safe length on this day")).not.toBeInTheDocument();
  });

  it.each([
    ["safe", 29, "Closest limit: 26h 29m of 28h, Dec 15 – 21."],
    ["exactly at the limit", 120, "Closest limit: 28h of 28h, Dec 15 – 21."],
  ])("a yes (%s) names the limit it comes closest to and its dates", (_, minutes, words) => {
    const check = checkOf(minutes);
    renderWithIntl(<CheckResult check={check} jobs={jobs} onDate={vi.fn()} />);
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Same times/ })).toBeNull();
  });

  it("names the tightest limit, not the busiest week, and a vacation day by its date", () => {
    const check = checkOf(29);
    check.tightest.meter = {
      ...check.tightest.meter,
      rule: "vacation_daily_cap",
      date: "2026-12-20",
      capMinutes: 480,
      usedMinutes: 420,
    };
    renderWithIntl(<CheckResult check={check} jobs={jobs} />);
    expect(
      screen.getByText("Closest limit: 7h of the 8h vacation-day limit, Sun, Dec 20."),
    ).toBeInTheDocument();
  });

  it.each([
    ["over the limit", checkOf(121, { nextSafeDate: "2026-12-26" })],
    [
      "at the same time as another shift",
      checkOf(20, {
        nextSafeDate: "2026-12-26",
        overlaps: [{ id: "s1", jobId: "j1", date: "2026-12-19", start: "17:00", end: "22:00" }],
      }),
    ],
  ])("a no (%s) offers the next day the same times are safe", async (_, check) => {
    const onDate = vi.fn();
    renderWithIntl(<CheckResult check={check} jobs={jobs} onDate={onDate} />);
    expect(screen.queryByText(/^Closest limit/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Same times on Sat, Dec 26" }));
    expect(onDate).toHaveBeenCalledExactlyOnceWith("2026-12-26");
  });

  it("says so when no later day is safe", () => {
    renderWithIntl(<CheckResult check={checkOf(121)} jobs={jobs} onDate={vi.fn()} />);
    expect(
      screen.getByText("These times aren't safe on any day in the 6 weeks after."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("tells screen readers the closest limit and the next safe day", () => {
    const { unmount } = renderWithIntl(<SpokenVerdict check={checkOf(29)} waiting={false} />);
    expect(screen.getByRole("status")).toHaveTextContent("Closest limit: 26h 29m of 28h");
    unmount();
    renderWithIntl(
      <SpokenVerdict check={checkOf(121, { nextSafeDate: "2026-12-26" })} waiting={false} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("The same times are safe on Sat, Dec 26.");
  });

  it("explains a week that was already over", () => {
    const check = checkOf(121);
    check.issues[0]!.preExisting = true;
    renderWithIntl(<CheckResult check={check} />);
    expect(screen.getByText("That week was already over before this shift.")).toBeInTheDocument();
  });
});
