import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ShiftSheet, type ShiftSheetState } from "@/components/shift-sheet";
import {
  ApiError,
  type ApiClient,
  type Branch,
  type Job,
  type LimitSettings,
  type Shift,
} from "@/lib/api";

import { checkOf, renderApp } from "../render";

vi.mock("@/i18n/navigation", () => ({
  Link: "a",
  usePathname: () => "/home",
  useRouter: () => ({ push: vi.fn() }),
}));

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
    listShifts: vi.fn(async () => []),
    getLimits: vi.fn(async () => ({ mode: "safe" }) as LimitSettings),
    checkShift: vi.fn(async () => checkOf(180)),
    ...overrides,
  };
}

/** The answer in the form; the live region says it a second time. */
const answer = (text: string) =>
  screen.findByText(text, { selector: "p:not([role=status]):not([role=status] *)" });

const shift: Shift = {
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
  source: "manual",
  note: "",
  createdAt: "",
  updatedAt: "",
};

describe("ShiftSheet", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:00+09:00") }));
  afterEach(() => vi.useRealTimers());

  it("checks the shift live and saves it", async () => {
    const onSave = vi.fn();
    const fake = api({ checkShift: vi.fn(async () => checkOf(20)) });
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      fake,
    );
    expect(await screen.findByText("Yes")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "With this shift, 15–21 Dec would be 26h 20m. The limit is 28h.",
    );

    expect(fake.checkShift).toHaveBeenCalledWith({
      date: "2026-12-19",
      start: "18:00",
      end: "21:00",
      breakMinutes: 0,
      excludeShiftId: undefined,
    });
    await userEvent.click(screen.getByRole("button", { name: "Add this shift" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "j1", date: "2026-12-19" }),
      undefined,
    );
  });

  it("waits for the branches, so that the shift is not saved without its own", async () => {
    let answer: (branches: Branch[]) => void = () => {};
    const onSave = vi.fn();
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api({
        checkShift: vi.fn(async () => checkOf(20)),
        listBranches: () => new Promise((r) => (answer = r)),
      }),
    );
    await screen.findByText("Yes");
    expect(screen.getByRole("button", { name: "Add this shift" })).toBeDisabled();
    await act(async () => answer([{ id: "b1", jobId: "j1", name: "Ikebukuro" } as Branch]));
    await userEvent.click(screen.getByRole("button", { name: "Add this shift" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ branchId: "b1" }), undefined);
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
    expect(await answer("You already work then:")).toBeInTheDocument();
    expect(screen.getByText("Sat 19 Dec, 17:00–22:00").closest("li")).toHaveTextContent("Konbini");
    expect(screen.getByRole("button", { name: "Add this shift" })).toBeDisabled();
  });

  it("shows the server's overlap refusal after an optimistic save failed", async () => {
    renderApp(
      <ShiftSheet
        state={{
          ...state,
          serverError: {
            error: new ApiError(409, "overlapping_shift", "secret"),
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
    const refusal = await screen.findByRole("alert");
    expect(refusal).toHaveTextContent("You already work then:");
    expect(refusal).toHaveTextContent("Konbini");
    expect(refusal).toHaveTextContent("Sat 19 Dec, 17:00–22:00");
    expect(screen.getByRole("button", { name: "Add this shift" })).toBeDisabled();
    // Changing the times clears the old refusal.
    await userEvent.clear(screen.getByLabelText("Start"));
    await userEvent.type(screen.getByLabelText("Start"), "22:00");
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("lets a shift over the limit be saved, and says that it is over", async () => {
    const onSave = vi.fn();
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api(),
    );
    const save = await screen.findByRole("button", { name: "Add it anyway, over the limit" });
    expect(screen.getByText("No")).toBeInTheDocument();
    await userEvent.click(save);
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("adds a shift that is over to the record, without a yes or a no", async () => {
    vi.setSystemTime(new Date("2026-12-20T12:00+09:00"));
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={() => {}} onDelete={() => {}} />,
      api(),
    );
    expect(await screen.findByRole("button", { name: "Add to your record" })).toBeEnabled();
    expect(screen.getByText("In the past")).toBeInTheDocument();
    expect(screen.queryByText("No")).not.toBeInTheDocument();
  });

  it("lets a shift be recorded when the check has failed, and says that it is not checked", async () => {
    const onSave = vi.fn();
    const checkShift = vi.fn(async () => Promise.reject(new Error("offline")));
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api({ checkShift }),
    );
    const save = await screen.findByRole("button", { name: "Add it, not checked" });
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(screen.getByText("Nokori has not checked this against your limit.")).toBeInTheDocument();
    await userEvent.click(save);
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("saves a new note without a check, but not new times", async () => {
    const onSave = vi.fn();
    renderApp(
      <ShiftSheet
        state={{ ...state, editing: shift }}
        onClose={() => {}}
        onSave={onSave}
        onDelete={() => {}}
      />,
      api({ checkShift: () => new Promise(() => {}) }),
    );
    const save = await screen.findByRole("button", { name: "Save the change" });
    expect(save).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "End: 30 minutes later" }));
    expect(save).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "End: 30 minutes earlier" }));
    await userEvent.click(save);
    expect(onSave).toHaveBeenCalledOnce();
  });

  it.each([
    [new ApiError(404, "not_found", "secret"), "This is not here any more."],
    [new ApiError(429, "rate_limited", "secret"), "Too many tries."],
    [new ApiError(500, "http_error", "secret"), "Something went wrong on our side."],
  ])("a failed save (%s) keeps the times and the answer", async (error, reason) => {
    renderApp(
      <ShiftSheet
        state={{ ...state, serverError: { error } }}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={() => {}}
      />,
      api(),
    );
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Not saved. Your times are still here.");
    expect(notice).toHaveFocus();
    expect(notice).not.toHaveTextContent("secret");
    expect(notice).toHaveTextContent(reason);
    expect(await screen.findByText("No")).toBeInTheDocument();
    expect(screen.getByLabelText("Start")).toHaveValue("18:00");
  });

  it("does not say that nothing was saved when the answer was lost", async () => {
    const serverError = { error: new TypeError("secret") };
    renderApp(
      <ShiftSheet
        state={{ ...state, serverError }}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={() => {}}
      />,
      api(),
    );
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("We don't know if this was saved.");
    expect(notice).toHaveTextContent("Look in your calendar before you try again.");
    expect(notice).not.toHaveTextContent(/Not saved|secret/);
  });

  it("Enter finishes a time and does not save the form", async () => {
    const onSave = vi.fn();
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api({ checkShift: async () => checkOf(20) }),
    );
    const end = await screen.findByLabelText("End");
    await userEvent.clear(end);
    await userEvent.type(end, "20{Enter}");
    expect(end).toHaveValue("20:00");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("half a time goes away when the times of last time are used", async () => {
    const last = { ...shift, date: "2026-12-16", start: "09:00", end: "12:00" };
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={() => {}} onDelete={() => {}} />,
      api({ listShifts: async () => [last] }),
    );
    const end = await screen.findByLabelText("End");
    await userEvent.clear(end);
    await userEvent.type(end, "99");
    await userEvent.tab();
    expect(end).toHaveValue("99");
    await userEvent.click(await screen.findByRole("button", { name: /^Same as last time/ }));
    expect(end).toHaveValue("12:00");
    expect(end).not.toHaveAttribute("aria-invalid");
  });

  it("says on which days there is a shift already", async () => {
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={() => {}} onDelete={() => {}} />,
      api({ listShifts: vi.fn(async () => [{ ...shift, date: "2026-12-16" }]) }),
    );
    expect(
      await screen.findByRole("radio", { name: /^Wed\s16\sDec, you have a shift: 18:00–21:00$/ }),
    ).toBeInTheDocument();
  });

  it("asks before removing", async () => {
    const onDelete = vi.fn();
    renderApp(
      <ShiftSheet
        state={{ ...state, editing: shift }}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={onDelete}
      />,
      api(),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Remove shift" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText("Remove this shift?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove shift" }));
    expect(onDelete).toHaveBeenCalledWith(shift);
  });
});
