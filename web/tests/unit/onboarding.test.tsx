import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Onboarding } from "@/components/onboarding";
import { TownProvider } from "@/components/town/town";
import {
  ApiError,
  type Job,
  type LimitSettings,
  type PermitStatus,
  type User,
  type VacationPeriod,
} from "@/lib/api";
import messages from "@/messages/en.json";

import { renderApp } from "../render";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("@/i18n/navigation", () => ({
  Link: "a",
  usePathname: () => "/onboarding",
  useRouter: () => router,
}));

const words = messages.Onboarding;
const skipWord = messages.Common.skip;
const user: User = {
  id: "u1",
  email: null,
  displayName: "Mei",
  locale: "en",
  timezone: "Asia/Tokyo",
  permitStatus: "comprehensive",
  isDemo: false,
};
const limits: LimitSettings = {
  mode: "safe",
  classWindowCapMinutes: 1680,
  vacationWindowCapMinutes: 2400,
  vacationDailyCapMinutes: 480,
  safetyBufferMinutes: 90,
  minSafetyBufferMinutes: 30,
} as LimitSettings;
const serverDown = () => Promise.reject(new ApiError(500, "internal", "no"));

function begin(hash = "", permitStatus: PermitStatus = "comprehensive") {
  window.history.replaceState(null, "", `/${hash}`);
  const jobs: Job[] = [];
  const api = {
    me: vi.fn(async () => ({ ...user, permitStatus })),
    listJobs: vi.fn(async () => [...jobs]),
    listVacations: vi.fn(async (): Promise<VacationPeriod[]> => []),
    getLimits: vi.fn(async () => limits),
    updateMe: vi.fn(async (patch: Partial<User>) => ({ ...user, ...patch })),
    updateLimits: vi.fn(async (input: object) => ({ ...limits, ...input })),
    createJob: vi.fn(async (input: object) => {
      const job = { id: `j${jobs.length + 1}`, archived: false, ...input } as Job;
      jobs.push(job);
      return job;
    }),
  };
  renderApp(
    <TownProvider>
      <Onboarding />
    </TownProvider>,
    api,
  );
  return api;
}

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const left = () => expect(router.push).toHaveBeenCalledWith("/home");
const stayed = () => expect(router.push).not.toHaveBeenCalled();
const notYet = () => screen.findByRole("radio", { name: new RegExp(words.permitNo) });

describe("Onboarding: no way out loses an answer", () => {
  beforeEach(() => {
    router.push.mockReset();
  });

  it("saves the permit when it is picked, before any way out", async () => {
    const api = begin();
    await userEvent.click(await notYet());
    expect(api.updateMe).toHaveBeenCalledWith({ permitStatus: "none" });
    await press(words.later);
    await waitFor(left);
  });

  it("leaves only after the permit is saved", async () => {
    const api = begin();
    let answer = () => {};
    api.updateMe.mockImplementation(
      () => new Promise((done) => (answer = () => done({ ...user, permitStatus: "none" }))),
    );
    await userEvent.click(await notYet());
    await press(words.later);
    stayed();
    await act(async () => answer());
    await waitFor(left);
  });

  it("stays with the reason when the permit cannot be saved, and tries again", async () => {
    const api = begin();
    api.updateMe.mockImplementation(serverDown);
    await userEvent.click(await notYet());
    await press(words.later);
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.Errors.server);
    expect(api.updateMe).toHaveBeenCalledTimes(2);
    expect(await notYet()).toBeChecked();
    stayed();
    api.updateMe.mockImplementation(async (patch) => ({ ...user, ...patch }));
    await press(words.later);
    await waitFor(left);
  });

  it("goes back to the permit when that is what could not be saved", async () => {
    const api = begin("#4");
    api.updateMe.mockImplementation(serverDown);
    await screen.findByText(messages.Settings.bufferBody);
    act(() => {
      window.history.replaceState(null, "", "/#1");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await userEvent.click(await notYet());
    act(() => {
      window.history.replaceState(null, "", "/#4");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await press(words.finish);
    expect(await screen.findByRole("heading", { name: words.permitTitle })).toHaveFocus();
    stayed();
  });

  it("saves the buffer, and stays when that fails", async () => {
    const api = begin("#4");
    api.updateLimits.mockImplementation(serverDown);
    await userEvent.click(await screen.findByRole("radio", { name: /^2h$/ }));
    await press(words.later);
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.Errors.server);
    stayed();
    api.updateLimits.mockImplementation(async (input) => ({ ...limits, ...input }));
    await press(words.finish);
    await waitFor(left);
    expect(api.updateLimits).toHaveBeenLastCalledWith(
      expect.objectContaining({ safetyBufferMinutes: 120, mode: "safe" }),
    );
  });

  it.each([words.later, skipWord])("asks before “%s” leaves a half-typed job", async (way) => {
    begin("#2");
    await userEvent.type(await screen.findByLabelText(/Job name/), "Lawson");
    await press(way);
    expect(await screen.findByText(words.unsavedTitle)).toBeInTheDocument();
    stayed();
    await press(words.unsavedStay);
    expect(screen.getByLabelText(/Job name/)).toHaveFocus();
    await press(way);
    await press(words.unsavedGo);
    if (way === words.later) await waitFor(left);
    else expect(screen.getByRole("heading", { name: words.vacationsTitle })).toBeInTheDocument();
  });

  it("asks at the end about a job left half-typed two steps before", async () => {
    begin("#2");
    await userEvent.type(await screen.findByLabelText(/Job name/), "Lawson");
    await press(skipWord);
    await press(words.unsavedGo);
    await press(skipWord);
    await press(words.finish);
    await press("Go to step 2");
    expect(screen.getByLabelText(/Job name/)).toHaveValue("Lawson");
    stayed();
  });
});

describe("Onboarding", () => {
  it("picks “Not yet” when the account says so, and else says what counts now", async () => {
    begin("", "none");
    expect(await notYet()).toBeChecked();
    expect(screen.queryByText(words.permitSkip)).not.toBeInTheDocument();
  });

  it("leaves the choice open while the account has what everyone begins with", async () => {
    begin();
    expect(await notYet()).not.toBeChecked();
    expect(screen.getByText(words.permitSkip)).toBeInTheDocument();
  });

  it("does not send a wage with a fraction, and says why", async () => {
    begin("#2");
    await userEvent.type(await screen.findByLabelText(/Job name/), "Lawson");
    await userEvent.type(screen.getByLabelText(/Hourly wage/), "1150.5{Enter}");
    expect(
      await screen.findByText(messages.Errors.codes.invalid_hourlyWageYen),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Lawson/ })).not.toBeInTheDocument();
  });

  it("puts the focus on a new job, and in the form for the next one", async () => {
    begin("#2");
    await userEvent.type(await screen.findByLabelText(/Job name/), "Lawson");
    await userEvent.type(screen.getByLabelText(/Hourly wage/), "1200{Enter}");
    await waitFor(() => expect(screen.getByRole("button", { name: /Lawson/ })).toHaveFocus());
    expect(screen.queryByText(words.unsavedTitle)).not.toBeInTheDocument();
    await press(words.anotherJob);
    expect(screen.getByLabelText(/Job name/)).toHaveFocus();
  });

  it("puts the focus in the first field of a new vacation", async () => {
    begin("#3");
    await userEvent.click(
      await screen.findByRole("button", { name: messages.Settings.addVacation }),
    );
    await waitFor(() =>
      expect(
        screen.getByLabelText(new RegExp(`^${messages.Settings.vacationLabel}`)),
      ).toHaveFocus(),
    );
  });

  it("does not move on while a job is being saved", async () => {
    const api = begin("#2");
    api.createJob.mockImplementation(() => new Promise(() => {}));
    await userEvent.type(await screen.findByLabelText(/Job name/), "Lawson");
    await userEvent.type(screen.getByLabelText(/Hourly wage/), "1200{Enter}");
    await press(skipWord);
    expect(screen.queryByText(words.unsavedTitle)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: words.jobsTitle })).toBeInTheDocument();
  });
});
