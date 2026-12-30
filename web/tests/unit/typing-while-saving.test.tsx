import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { JobsStep } from "@/components/onboarding";
import { Branches, JobForm } from "@/components/settings/job-editor";
import { VacationForm } from "@/components/settings/vacation-editor";
import type { ApiClient, Job } from "@/lib/api";

import { renderApp } from "../render";

vi.mock("@/components/app-shell", () => ({
  AuthGate: () => null,
  useToday: () => "2026-12-31",
  useUser: () => ({ timezone: "Asia/Tokyo" }),
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({}) }));

// A save takes a while. Words typed in the meantime stay, and the next save
// changes what was just made instead of making it twice.

/** An answer that comes when the test says so. */
function slow() {
  let settle = { ok: () => {}, fail: () => {} };
  const send = vi.fn(
    (...args: unknown[]) =>
      new Promise((resolve, reject) => {
        settle = {
          ok: () => resolve({ id: "made", archived: false, ...(args.at(-1) as object) }),
          fail: () => reject(new Error("no")),
        };
      }),
  );
  return {
    send,
    answer: () => act(async () => settle.ok()),
    refuse: () => act(async () => settle.fail()),
  };
}
const press = (name: RegExp) => userEvent.click(screen.getByRole("button", { name }));
const field = (name: RegExp) => screen.getByLabelText(name);
const konbini = { id: "j1", name: "Konbini", color: "#0F766E", hourlyWageYen: 1200 } as Job;
const show = (ui: React.ReactElement, api: object) => renderApp(ui, api as Partial<ApiClient>);

describe("a new vacation", () => {
  const dates = async () => {
    await userEvent.type(field(/^First day/), "2027-07-20");
    await userEvent.type(field(/^Last day/), "2027-08-31");
  };

  it("keeps a name typed while it is saved, and saves it into the same vacation", async () => {
    const { send: createVacation, answer } = slow();
    const updateVacation = vi.fn(async (id: string, v: object) => ({ id, ...v }));
    const onDone = vi.fn();
    show(<VacationForm onDone={onDone} />, { createVacation, updateVacation });
    await dates();
    await press(/^Add vacation/);
    await userEvent.type(field(/^Name/), "Summer");
    await answer();
    expect(onDone).not.toHaveBeenCalled();
    expect(field(/^Name/)).toHaveValue("Summer");
    expect(screen.getByText("Not saved yet.")).toBeVisible();
    await press(/^Save vacation/);
    expect(createVacation).toHaveBeenCalledOnce();
    expect(updateVacation).toHaveBeenCalledWith(
      "made",
      expect.objectContaining({ label: "Summer", startDate: "2027-07-20" }),
    );
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("closes when nothing was typed in the meantime", async () => {
    const { send: createVacation, answer } = slow();
    const onDone = vi.fn();
    show(<VacationForm onDone={onDone} />, { createVacation });
    await dates();
    await press(/^Add vacation/);
    await answer();
    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe("a job", () => {
  const fill = async () => {
    await userEvent.type(field(/^Job name/), "Lawson");
    await userEvent.type(field(/^Hourly wage/), "1200");
  };

  it("keeps the pay typed while it is added, and saves it into the same job", async () => {
    const { send: createJob, answer } = slow();
    const updateJob = vi.fn(async (id: string, j: object) => ({ ...konbini, ...j, id }));
    const onDone = vi.fn();
    show(<JobForm onDone={onDone} />, { createJob, updateJob, listJobs: async () => [] });
    await fill();
    await press(/^Add job/);
    await userEvent.type(field(/^Transport/), "300");
    await answer();
    expect(onDone).not.toHaveBeenCalled();
    expect(field(/^Transport/)).toHaveValue(300);
    expect(screen.getByText("Not saved yet.")).toBeVisible();
    await press(/^Save job/);
    expect(createJob).toHaveBeenCalledOnce();
    expect(updateJob).toHaveBeenCalledWith(
      "made",
      expect.objectContaining({ name: "Lawson", transportYenPerShift: 300 }),
    );
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("keeps words typed while an edit is saved", async () => {
    const { send: updateJob, answer } = slow();
    const onDone = vi.fn();
    show(<JobForm job={konbini} onDone={onDone} />, {
      updateJob,
      listJobs: async () => [konbini],
      listBranches: async () => [],
    });
    await press(/^Save job/);
    await userEvent.type(field(/^Job name/), " Ueno");
    await answer();
    expect(onDone).not.toHaveBeenCalled();
    expect(field(/^Job name/)).toHaveValue("Konbini Ueno");
  });

  it("still makes only one job when the first try failed", async () => {
    const { send: createJob, answer, refuse } = slow();
    const onDone = vi.fn();
    show(<JobForm onDone={onDone} />, { createJob, listJobs: async () => [] });
    await fill();
    await press(/^Add job/);
    await userEvent.type(field(/^Transport/), "300");
    await refuse();
    expect(field(/^Transport/)).toHaveValue(300);
    expect(screen.queryByText("Not saved yet.")).toBeNull(); // the error says it
    await press(/^Add job/);
    await answer();
    expect(createJob).toHaveBeenCalledTimes(2);
    expect(createJob).toHaveBeenLastCalledWith(
      expect.objectContaining({ transportYenPerShift: 300 }),
    );
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("in the first steps keeps its form, also when it is the first job of all", async () => {
    const { send, answer } = slow();
    const updateJob = vi.fn(async (id: string, j: object) => ({ ...konbini, ...j, id }));
    const jobs: Job[] = [];
    const createJob = async (j: object) => {
      const made = (await send(j)) as Job;
      jobs.push(made);
      return made;
    };
    show(<JobsStep onBack={() => {}} onNext={() => {}} />, {
      createJob,
      updateJob,
      listJobs: async () => [...jobs],
    });
    await screen.findByLabelText(/^Job name/);
    await fill();
    await press(/^Add job/);
    await userEvent.type(field(/^Job name/), " Ueno");
    await answer();
    expect(field(/^Job name/)).toHaveValue("Lawson Ueno");
    expect(field(/^Job name/)).toHaveFocus();
    await press(/^Save job/);
    expect(send).toHaveBeenCalledOnce();
    expect(updateJob).toHaveBeenCalledWith(
      "made",
      expect.objectContaining({ name: "Lawson Ueno" }),
    );
    expect(screen.queryByLabelText(/^Job name/)).toBeNull();
  });
});

describe("a new branch", () => {
  it("keeps an address typed while it is saved, and is never added twice", async () => {
    const { send: createBranch, answer } = slow();
    const updateBranch = vi.fn(async (_job: string, id: string, b: object) => ({ id, ...b }));
    show(<Branches job={konbini} />, { createBranch, updateBranch, listBranches: async () => [] });
    await press(/^Add branch/);
    await userEvent.type(field(/^Branch name/), "Ueno");
    await press(/^Save$/);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await userEvent.type(field(/^Address/), "Ueno 1-2-3");
    await answer();
    expect(field(/^Address/)).toHaveValue("Ueno 1-2-3");
    await press(/^Save$/);
    expect(createBranch).toHaveBeenCalledOnce();
    expect(updateBranch).toHaveBeenCalledWith("j1", "made", {
      name: "Ueno",
      address: "Ueno 1-2-3",
    });
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
