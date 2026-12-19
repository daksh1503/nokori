import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ShiftSheet, type ShiftSheetState } from "@/components/shift-sheet";
import type { ApiClient, Job } from "@/lib/api";

import { checkOf, renderApp } from "../render";

const job: Job = {
  id: "j1",
  name: "Konbini",
  color: "#0F766E",
  hourlyWageYen: 1150,
  transportYenPerShift: 0,
  payPeriodCloseDay: null,
  archived: false,
  createdAt: "",
  updatedAt: "",
};

const state: ShiftSheetState = {
  values: {
    jobId: "",
    branchId: "",
    date: "2026-12-19",
    start: "18:00",
    end: "21:00",
    breakMinutes: "",
    note: "",
  },
};

function api(overrides: Partial<ApiClient> = {}): Partial<ApiClient> {
  return {
    listJobs: vi.fn(async () => [job]),
    listBranches: vi.fn(async () => []),
    checkShift: vi.fn(async () => checkOf(180)),
    ...overrides,
  };
}

describe("ShiftSheet", () => {
  it("checks the shift live and saves it", async () => {
    const onSave = vi.fn();
    const fake = api({ checkShift: vi.fn(async () => checkOf(20)) });
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      fake,
    );
    expect(await screen.findByText("Safe to take")).toBeInTheDocument();
    expect(fake.checkShift).toHaveBeenCalledWith({
      date: "2026-12-19",
      start: "18:00",
      end: "21:00",
      breakMinutes: 0,
      excludeShiftId: undefined,
    });
    await userEvent.click(screen.getByRole("button", { name: "Save shift" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "j1", date: "2026-12-19" }),
      undefined,
    );
  });

  it("warns about an overlapping shift and blocks saving", async () => {
    const fake = api({
      checkShift: vi.fn(async () =>
        checkOf(180, {
          overlaps: [{ id: "s9", jobId: "j1", date: "2026-12-19", start: "17:00", end: "22:00" }],
        }),
      ),
    });
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={() => {}} onDelete={() => {}} />,
      fake,
    );
    expect(await screen.findByText("You already work then")).toBeInTheDocument();
    expect(screen.getByText("Sat, Dec 19 17:00–22:00, Konbini")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save shift" })).toBeDisabled();
  });

  it("shows the server's overlap refusal after an optimistic save failed", async () => {
    renderApp(
      <ShiftSheet
        state={{
          ...state,
          serverError: {
            message: "You already have a shift at this time.",
            conflicts: [
              { id: "s9", jobId: "j1", date: "2026-12-19", start: "17:00", end: "22:00" },
            ],
          },
        }}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={() => {}}
      />,
      api(),
    );
    expect(await screen.findByText("You already have a shift at this time")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save shift" })).toBeDisabled();
    // Changing the times clears the old refusal.
    await userEvent.clear(screen.getByLabelText("Start"));
    await userEvent.type(screen.getByLabelText("Start"), "22:00");
    await waitFor(() =>
      expect(screen.queryByText("You already have a shift at this time")).not.toBeInTheDocument(),
    );
  });

  it("asks twice before deleting", async () => {
    const onDelete = vi.fn();
    const shift = {
      id: "s1",
      jobId: "j1",
      branchId: null,
      date: "2026-12-19",
      start: "18:00",
      end: "21:00",
      endsNextDay: false,
      breakMinutes: 0,
      workedMinutes: 180,
      startAt: "",
      endAt: "",
      source: "manual" as const,
      note: "",
      createdAt: "",
      updatedAt: "",
    };
    renderApp(
      <ShiftSheet
        state={{ ...state, editing: shift }}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={onDelete}
      />,
      api(),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Delete shift" }));
    expect(onDelete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Tap again to delete" }));
    expect(onDelete).toHaveBeenCalledWith(shift);
  });
});
