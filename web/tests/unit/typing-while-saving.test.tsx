import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { JobsStep } from "@/components/onboarding/jobs-step";
import { Branches } from "@/components/settings/branches";
import { JobForm } from "@/components/settings/job-editor";
import { VacationForm } from "@/components/settings/vacation-editor";
import type { ApiClient, Job } from "@/lib/api";
import { useQuery } from "@/lib/query";

import { renderApp } from "../render";

// A save takes a while. Words typed in the meantime stay, and the next save
// changes what was just made instead of making it twice.

/** An answer that comes when the test says so. */
function slow() {
  let answer = () => {};
  const create = vi.fn(
    (...args: unknown[]) =>
      new Promise((resolve) => {
        answer = () => resolve({ id: "made", archived: false, ...(args.at(-1) as object) });
      }),
  );
  return { create, answer: () => act(async () => answer()) };
}
const save = () => userEvent.click(screen.getByRole("button", { name: "Save" }));
const field = (name: RegExp) => screen.getByLabelText(name);
const konbini = { id: "j1", name: "Konbini", color: "#0f766e", hourlyWageYen: 1200 } as Job;

describe("a new vacation", () => {
  const begin = (api: object) => {
    const onDone = vi.fn();
    renderApp(<VacationForm onDone={onDone} />, api as Partial<ApiClient>);
    return onDone;
  };
  const dates = async () => {
    await userEvent.type(field(/^First day/), "2027-07-20");
    await userEvent.type(field(/^Last day/), "2027-08-31");
  };

  it("keeps a name typed while it is saved, and saves it into the same vacation", async () => {
    const { create, answer } = slow();
    const updateVacation = vi.fn(async (id: string, v: object) => ({ id, ...v }));
    const onDone = begin({ createVacation: create, updateVacation });
    await dates();
    await save();
    await userEvent.type(field(/^Name/), "Summer");
    await answer();
    expect(onDone).not.toHaveBeenCalled();
    expect(field(/^Name/)).toHaveValue("Summer");
    expect(screen.getByText("Not saved yet")).toBeVisible();
    await save();
    expect(create).toHaveBeenCalledOnce();
    expect(updateVacation).toHaveBeenCalledWith(
      "made",
      expect.objectContaining({ label: "Summer" }),
    );
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("closes when nothing was typed in the meantime", async () => {
    const { create, answer } = slow();
    const onDone = begin({ createVacation: create });
    await dates();
    await save();
    await answer();
    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe("a new job", () => {
  it("in My room keeps the pay typed while it is saved", async () => {
    const { create, answer } = slow();
    const updateJob = vi.fn(async (id: string, job: object) => ({ ...konbini, ...job, id }));
    const onDone = vi.fn();
    renderApp(<JobForm onDone={onDone} />, {
      createJob: create,
      updateJob,
      listJobs: async () => [],
    } as object);
    await userEvent.type(field(/^Job name/), "Lawson");
    await userEvent.type(field(/^Hourly wage/), "1200");
    await save();
    await userEvent.type(field(/^Transport/), "300");
    await answer();
    expect(onDone).not.toHaveBeenCalled();
    expect(field(/^Transport/)).toHaveValue("300");
    await save();
    expect(create).toHaveBeenCalledOnce();
    expect(updateJob).toHaveBeenCalledWith(
      "made",
      expect.objectContaining({ name: "Lawson", transportYenPerShift: 300 }),
    );
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("in the first steps keeps its form, also when it is the first job of all", async () => {
    const { create, answer } = slow();
    const updateJob = vi.fn(async (id: string, job: object) => ({ ...konbini, ...job, id }));
    const jobs: Job[] = [];
    function Step() {
      const [onForm] = useState(() => () => {});
      return <JobsStep jobs={useQuery("jobs", (a) => a.listJobs())} onForm={onForm} />;
    }
    renderApp(<Step />, {
      createJob: async (job: object) => {
        const made = (await create(job)) as Job;
        jobs.push(made);
        return made;
      },
      updateJob,
      listJobs: async () => [...jobs],
    } as object);
    await userEvent.type(await screen.findByLabelText(/^Job name/), "Lawson");
    await userEvent.type(field(/^Hourly wage/), "1200");
    await save();
    await userEvent.type(field(/^Job name/), " Ueno");
    await answer();
    expect(field(/^Job name/)).toHaveValue("Lawson Ueno");
    expect(field(/^Job name/)).toHaveFocus();
    await save();
    expect(create).toHaveBeenCalledOnce();
    expect(updateJob).toHaveBeenCalledWith(
      "made",
      expect.objectContaining({ name: "Lawson Ueno" }),
    );
    expect(screen.queryByLabelText(/^Job name/)).toBeNull();
  });
});

describe("a new branch", () => {
  it("keeps an address typed while it is saved", async () => {
    const { create, answer } = slow();
    const updateBranch = vi.fn(async (_job: string, id: string, b: object) => ({ id, ...b }));
    renderApp(<Branches job={konbini} onUnsaved={() => {}} />, {
      createBranch: create,
      updateBranch,
      listBranches: async () => [],
    } as object);
    await userEvent.click(await screen.findByRole("button", { name: /branch/i }));
    const [name, address] = screen.getAllByRole("textbox");
    await userEvent.type(name, "Ueno");
    await save();
    await userEvent.type(address, "Ueno 1-2-3");
    await answer();
    expect(address).toHaveValue("Ueno 1-2-3");
    await save();
    expect(create).toHaveBeenCalledOnce();
    expect(updateBranch).toHaveBeenCalledWith("j1", "made", {
      name: "Ueno",
      address: "Ueno 1-2-3",
    });
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
