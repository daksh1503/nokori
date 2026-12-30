import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { ShiftSheet, type ShiftSheetState } from "@/components/shift-sheet";
import {
  dragSpan,
  LONGEST,
  placeShifts,
  shared,
  spanOf,
  STRIP,
  timesOf,
  type Grip,
} from "@/components/sheets/strip";
import { Sheet } from "@/components/ui/sheet";
import type { ApiClient, Job, Shift, ShiftCheck } from "@/lib/api";

import { checkOf, renderApp } from "../render";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: { children: React.ReactNode; href: string }) => (
    <a {...props}>{children}</a>
  ),
}));

vi.mock("@/components/app-shell", () => ({ useUser: () => ({ timezone: "Asia/Tokyo" }) }));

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
    checkShift: vi.fn(async () => checkOf(180)),
    ...overrides,
  };
}

const at = (h: number, m = 0) => h * 60 + m;

describe("times on the strip", () => {
  it.each([
    ["17:00", "22:00", at(17), at(22)],
    ["22:00", "05:00", at(22), at(29)], // a night shift runs on past midnight
    ["18:00", "00:00", at(18), at(24)], // ends at exactly 24:00
    ["00:00", "00:15", at(0), at(0, 15)],
    ["09:00", "09:00", at(9), at(33)], // the same time is the next day
    ["23:59", "00:00", at(23, 59), at(24)],
  ])("%s–%s", (start, end, from, to) => {
    expect(spanOf(start, end)).toEqual({ from, to });
    expect(timesOf({ from, to })).toEqual({ start, end });
  });
});

describe("dragging on the strip", () => {
  it.each<[string, string, string, Grip, number, string, string]>([
    // 15-minute steps
    ["rounds down below half a step", "17:00", "22:00", "end", 7, "17:00", "22:00"],
    ["rounds up from half a step", "17:00", "22:00", "end", 8, "17:00", "22:15"],
    ["lands odd times on a quarter hour", "17:00", "22:07", "end", 5, "17:00", "22:15"],
    ["moves in steps too", "17:00", "22:00", "move", -50, "16:15", "21:15"],
    ["keeps an odd length when moved", "09:07", "12:00", "move", 60, "10:00", "12:53"],
    // Midnight
    ["ends at exactly 24:00", "17:00", "22:00", "end", 120, "17:00", "00:00"],
    ["ends one step after midnight", "17:00", "22:00", "end", 135, "17:00", "00:15"],
    ["comes back from the next day", "20:00", "01:30", "end", -150, "20:00", "23:00"],
    ["moves across midnight", "17:00", "22:00", "move", 240, "21:00", "02:00"],
    ["starts no later than 23:45", "22:00", "02:00", "start", 600, "23:45", "02:00"],
    ["moves no later than a 23:45 start", "17:00", "22:00", "move", 900, "23:45", "04:45"],
    // Shortest and longest
    ["is never shorter than 15 minutes (end)", "17:00", "22:00", "end", -600, "17:00", "17:15"],
    ["is never shorter than 15 minutes (start)", "17:00", "22:00", "start", 600, "21:45", "22:00"],
    ["is never a full day", "00:15", "12:00", "end", 1440, "00:15", "00:00"],
    ["start never makes it a full day", "12:00", "06:00", "start", -720, "06:15", "06:00"],
    // The edges of the strip
    ["starts no earlier than midnight", "02:00", "06:00", "start", -300, "00:00", "06:00"],
    ["moves no earlier than midnight", "02:00", "06:00", "move", -300, "00:00", "04:00"],
    ["ends no later than 08:00 the next day", "20:00", "05:00", "end", 600, "20:00", "08:00"],
    ["a long night stops at the end of the strip", "18:00", "04:00", "move", 600, "22:00", "08:00"],
  ])("%s", (_, start, end, grip, delta, newStart, newEnd) => {
    expect(timesOf(dragSpan(spanOf(start, end), grip, delta))).toEqual({
      start: newStart,
      end: newEnd,
    });
  });

  it("a typed shift that runs off the strip stays put until it is really moved", () => {
    const long = spanOf("23:00", "10:00");
    expect(long.to).toBeGreaterThan(STRIP);
    expect(dragSpan(long, "move", 0)).toEqual(long);
    expect(timesOf(dragSpan(long, "move", -120))).toEqual({ start: "21:00", end: "08:00" });
  });

  it("every drag gives a real shift on the strip", () => {
    for (const grip of ["start", "end", "move"] as const)
      for (let from = 0; from < 1440; from += 45)
        for (const length of [15, 300, 480, LONGEST])
          for (let delta = -2000; delta <= 2000; delta += 130) {
            const s = dragSpan({ from, to: from + length }, grip, delta);
            expect(s.from).toBeGreaterThanOrEqual(0);
            expect(s.from).toBeLessThan(1440);
            expect(s.to - s.from).toBeGreaterThanOrEqual(15);
            expect(s.to - s.from).toBeLessThan(1440);
            expect(spanOf(timesOf(s).start, timesOf(s).end)).toEqual(s);
          }
  });
});

describe("saved shifts on the strip", () => {
  const saved = (id: string, date: string, start: string, end: string, endsNextDay = false) =>
    ({ id, jobId: "j1", date, start, end, endsNextDay }) as Shift;
  const all = [
    saved("before", "2026-12-18", "20:00", "01:30", true),
    saved("same", "2026-12-19", "09:00", "13:00"),
    saved("midnight", "2026-12-19", "18:00", "00:00", true),
    saved("after", "2026-12-20", "06:00", "11:00"),
    saved("later", "2026-12-20", "08:00", "12:00"),
    saved("yesterday", "2026-12-18", "09:00", "17:00"),
  ];

  it("places the day's shifts, last night's end and the next morning, cut to the strip", () => {
    expect(placeShifts(all, "2026-12-19").map((p) => [p.shift.id, p.from, p.to])).toEqual([
      ["before", 0, at(1, 30)],
      ["same", at(9), at(13)],
      ["midnight", at(18), at(24)],
      ["after", at(30), at(32)],
    ]);
  });

  it("leaves out the shift being edited", () => {
    expect(placeShifts(all, "2026-12-19", "same").map((p) => p.shift.id)).toEqual([
      "before",
      "midnight",
      "after",
    ]);
  });

  it.each([
    ["one minute in", at(12, 59), at(15), { from: at(12, 59), to: at(13) }],
    ["touching is not overlapping", at(13), at(15), undefined],
    ["inside", at(10), at(11), { from: at(10), to: at(11) }],
  ])("%s", (_, from, to, expected) => {
    expect(shared({ from, to }, { from: at(9), to: at(13) })).toEqual(expected);
  });
});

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

  it("picks the job from tappable options", async () => {
    const onSave = vi.fn();
    const ramen = { ...job, id: "j2", name: "Ramen shop with a very long name", color: "#C2410C" };
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api({
        listJobs: vi.fn(async () => [job, ramen]),
        checkShift: vi.fn(async () => checkOf(20)),
      }),
    );
    expect(await screen.findByRole("radio", { name: "Konbini" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: ramen.name }));
    expect(screen.getByRole("group", { name: "Job" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save shift" }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ jobId: "j2" }), undefined),
    );
  });

  it("still saves a shift that goes over, after the warning", async () => {
    const onSave = vi.fn();
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api({ checkShift: vi.fn(async () => checkOf(121)) }),
    );
    expect(await screen.findByText("Not safe")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save anyway" }));
    expect(onSave).toHaveBeenCalled();
  });

  it("never leaves an old verdict standing for new times, or saves before the warning", async () => {
    const onSave = vi.fn();
    let answer: (c: ShiftCheck) => void = () => {};
    const checkShift = vi
      .fn()
      .mockResolvedValueOnce(checkOf(20))
      .mockImplementationOnce(() => new Promise<ShiftCheck>((r) => (answer = r)));
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api({ checkShift }),
    );
    expect(await screen.findByText("Safe to take")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("End"), { target: { value: "23:30" } });
    expect(screen.queryByText("Safe to take")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save shift" }));
    await waitFor(() => expect(checkShift).toHaveBeenCalledTimes(2));
    answer(checkOf(121));
    expect(await screen.findByText("Not safe")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save anyway" }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("an early press on Save goes through once the check says it is safe", async () => {
    const onSave = vi.fn();
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={onSave} onDelete={() => {}} />,
      api({ checkShift: vi.fn(async () => checkOf(20)) }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Save shift" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  });

  it("asks for a date instead of breaking on a five-digit year", async () => {
    renderApp(
      <ShiftSheet
        state={{ values: { ...state.values, date: "20266-12-28" } }}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={() => {}}
      />,
      api(),
    );
    expect(await screen.findByLabelText("Date")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save shift" })).toBeDisabled();
  });

  it("says when the save failed for another reason, and lets you try again", async () => {
    renderApp(
      <ShiftSheet
        state={{ ...state, serverError: { message: "Something went wrong." } }}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={() => {}}
      />,
      api({ checkShift: vi.fn(async () => checkOf(20)) }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save. Something went wrong.",
    );
    expect(await screen.findByRole("button", { name: "Save shift" })).toBeEnabled();
  });

  it.each([
    ["one minute shorter than the shift", "179", true],
    ["as long as the shift", "180", false],
  ])("a break %s", async (_, minutes, allowed) => {
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={() => {}} onDelete={() => {}} />,
      api({ checkShift: vi.fn(async () => checkOf(1)) }),
    );
    await userEvent.type(await screen.findByLabelText("Unpaid break (minutes)"), minutes);
    const save = screen.getByRole("button", { name: "Save shift" });
    if (allowed) await waitFor(() => expect(save).toBeEnabled());
    else {
      expect(screen.getByText("The break must be shorter than the shift.")).toBeInTheDocument();
      expect(save).toBeDisabled();
    }
  });

  it("says so when the check can't be reached", async () => {
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={() => {}} onDelete={() => {}} />,
      api({
        checkShift: vi.fn(async () => {
          throw new TypeError("Failed to fetch");
        }),
      }),
    );
    expect(await screen.findByText("We couldn't check this shift")).toBeInTheDocument();
    expect(screen.getByText("Can't reach Nokori. Check your connection.")).toBeInTheDocument();
  });

  it("sends someone without a job to Settings instead of a dead end", async () => {
    renderApp(
      <ShiftSheet state={state} onClose={() => {}} onSave={() => {}} onDelete={() => {}} />,
      api({ listJobs: vi.fn(async () => []) }),
    );
    expect(await screen.findByRole("link", { name: "Add one in Settings" })).toHaveAttribute(
      "href",
      "/settings#jobs",
    );
    expect(screen.getByRole("button", { name: "Save shift" })).toBeDisabled();
  });
});

describe("closing a sheet", () => {
  /** A page with sheets that open from code, never from a Radix trigger. */
  function Page() {
    const [sheet, setSheet] = useState<"first" | "second" | null>(null);
    const [listed, setListed] = useState(true);
    return (
      <main onKeyDown={(e) => e.key === "n" && setSheet("first")}>
        <h1>Page</h1>
        <button onClick={() => setSheet("first")}>Open</button>
        <section aria-labelledby="list-title">
          <h2 id="list-title">List</h2>
          {listed ? <button onClick={() => setSheet("first")}>Item</button> : null}
        </section>
        <Sheet open={sheet === "first"} onOpenChange={() => setSheet(null)} title="First">
          <button onClick={() => setSheet("second")}>Go on</button>
          <button
            onClick={() => {
              setListed(false);
              setSheet(null);
            }}
          >
            Remove
          </button>
        </Sheet>
        <Sheet open={sheet === "second"} onOpenChange={() => setSheet(null)} title="Second">
          <input aria-label="Name" autoFocus />
        </Sheet>
      </main>
    );
  }
  const gone = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  it("gives focus back to what opened it", async () => {
    renderApp(<Page />, {});
    const opener = screen.getByRole("button", { name: "Open" });
    await userEvent.click(opener);
    expect(screen.getByRole("dialog", { name: "First" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await gone();
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("goes to the page's title when a shortcut opened it with nothing focused", async () => {
    renderApp(<Page />, {});
    expect(document.body).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("main"), { key: "n" });
    await userEvent.keyboard("{Escape}");
    await gone();
    const title = screen.getByRole("heading", { name: "Page" });
    await waitFor(() => expect(title).toHaveFocus());
    // It is not left behind as a tab stop.
    await userEvent.tab();
    expect(title).not.toHaveAttribute("tabindex");
  });

  it("goes to the section's heading when what opened it was deleted", async () => {
    renderApp(<Page />, {});
    await userEvent.click(screen.getByRole("button", { name: "Item" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await gone();
    await waitFor(() => expect(screen.getByRole("heading", { name: "List" })).toHaveFocus());
  });

  it("goes back to the start after one sheet led to another", async () => {
    renderApp(<Page />, {});
    const opener = screen.getByRole("button", { name: "Open" });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole("button", { name: "Go on" }));
    // The closing sheet leaves the new one's field alone.
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await gone();
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
