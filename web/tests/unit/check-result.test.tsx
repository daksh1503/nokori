import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CheckResult, verdictOf } from "@/components/check-result";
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

  it("explains a week that was already over", () => {
    const check = checkOf(121);
    check.issues[0]!.preExisting = true;
    renderWithIntl(<CheckResult check={check} />);
    expect(screen.getByText("That week was already over before this shift.")).toBeInTheDocument();
  });
});
