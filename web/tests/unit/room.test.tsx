import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UserContext } from "@/components/frame/user";
import { SettingsPage } from "@/components/settings-page";
import { ApiError, type ApiClient, type User } from "@/lib/api";
import { useQuery } from "@/lib/query";

import { NOW } from "../../e2e/accounts";
import { recordedApi } from "../recorded";
import { renderApp } from "../render";

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/components/town/town", () => ({
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
  useDoor: () => {},
}));

/** As AuthGate does it: whoever is signed in stands in the cache as "me". */
function SignedIn() {
  const me = useQuery("me", (api) => api.me());
  if (!me.data) return null;
  return (
    <UserContext.Provider value={me.data as User}>
      <SettingsPage />
    </UserContext.Provider>
  );
}

async function openRoom(hash = "", changed: Partial<ApiClient> = {}) {
  window.history.pushState(null, "", `/settings/${hash}`);
  const api = { ...recordedApi("demo"), ...changed };
  renderApp(<SignedIn />, api);
  await screen.findByRole("heading", { level: 1, name: "My room" });
  return api;
}
const box = () => screen.getByRole("dialog");
const press = (name: string | RegExp) =>
  userEvent.click(within(box()).getByRole("button", { name }));
/** Long enough for the browser's own step back and what follows it. */
const settled = () => new Promise((done) => setTimeout(done, 80));

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) }));
afterEach(async () => {
  await settled();
  vi.useRealTimers();
});

describe("a setting that a link opened", () => {
  const ways = {
    "the key": () => press("Close"),
    Escape: () => userEvent.keyboard("{Escape}"),
    Back: async () => window.history.back(),
  };
  it.each(
    ["limits", "jobs", "permit", "vacations"].flatMap((thing) =>
      Object.keys(ways).map((way) => [thing, way as keyof typeof ways] as const),
    ),
  )("#%s is closed by %s and stays closed", async (thing, way) => {
    await openRoom(`#${thing}`);
    await screen.findByRole("dialog");
    await settled();
    await ways[way]();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await settled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.hash).toBe("");
  });
});

describe("a job the API or the form refuses", () => {
  const openJob = async (changed: Partial<ApiClient> = {}) => {
    const api = await openRoom("#jobs", changed);
    await userEvent.click(await screen.findByRole("button", { name: /^Konbini/ }));
    return api;
  };
  const write = async (label: RegExp, text: string) => {
    const field = within(box()).getByLabelText(label);
    await userEvent.clear(field);
    await userEvent.type(field, text);
  };

  it("never shows the text of the server", async () => {
    await openJob({
      updateJob: () => Promise.reject(new ApiError(400, "invalid_name", "use 1 to 100 runes")),
    });
    await write(/^Job name/, "Bakery");
    await press("Save");
    expect(await within(box()).findByText("Write a name. It can be short.")).toBeVisible();
    expect(box()).not.toHaveTextContent(/runes/);
  });

  it.each([
    [/^Hourly wage/, "1150.5", "Write the wage in whole yen, for example 1200."],
    [/^Transport/, "300.5", "Write the amount in whole yen, for example 500."],
    [/^Closing day/, "2.5", "Write a day from 1 to 31."],
    [/^Closing day/, "32", "Write a day from 1 to 31."],
    [/^Closing day/, "0", "Write a day from 1 to 31."],
  ])("%s %s is not sent", async (label, text, reason) => {
    const updateJob = vi.fn();
    await openJob({ updateJob });
    await write(label, text);
    await press("Save");
    expect(await within(box()).findByText(reason)).toBeVisible();
    expect(updateJob).not.toHaveBeenCalled();
  });
});

describe("a job in the box", () => {
  it("hangs as a uniform with its wage and all its branches", async () => {
    await openRoom("#jobs");
    const job = await screen.findByRole("button", { name: /^Konbini/ });
    await waitFor(() =>
      expect(job).toHaveAccessibleName("Konbini ¥1,150 an hour Shibuya store Shinjuku store"),
    );
  });

  it("has one stop for Tab among its colours: the picked one", async () => {
    await openRoom("#jobs");
    await userEvent.click(await screen.findByRole("button", { name: /^Konbini/ }));
    const stops = () =>
      within(box())
        .getAllByRole<HTMLInputElement>("radio")
        .filter((r) => r.tabIndex >= 0);
    expect(stops()).toEqual([within(box()).getByRole("radio", { checked: true })]);
    await userEvent.click(within(box()).getByRole("radio", { name: "Pink" }));
    expect(stops()).toEqual([within(box()).getByRole("radio", { name: "Pink" })]);
  });

  it("asks before what is typed is lost", async () => {
    await openRoom("#jobs");
    await userEvent.click(await screen.findByRole("button", { name: /^Konbini/ }));
    await userEvent.click(within(box()).getByRole("radio", { name: "Pink" }));
    expect(within(box()).getByText("Not saved yet")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await settled();
    expect(box()).toBeVisible();
  });
});

describe("another time zone", () => {
  const user = async () => (await recordedApi("demo").me()) as User;
  const pickNepal = async (updateMe: ApiClient["updateMe"]) => {
    await openRoom("", { updateMe });
    await userEvent.click(screen.getAllByRole("button", { name: /^Time zone/ })[0]!);
    await userEvent.type(within(box()).getByLabelText(/^Search/), "Nepal");
    await press(/Kathmandu/);
  };

  it("says first what it changes, and is not saved by the tap", async () => {
    const updateMe = vi.fn();
    await pickNepal(updateMe);
    expect(
      within(box()).getByText(
        "This changes how days are counted. If you work in Japan, keep Asia/Tokyo.",
      ),
    ).toBeVisible();
    expect(updateMe).not.toHaveBeenCalled();
    await press("Keep Asia/Tokyo");
    expect(within(box()).queryByText(/how days are counted/)).toBeNull();
    expect(updateMe).not.toHaveBeenCalled();
  });

  it("shows today's answer once it is saved", async () => {
    const me = await user();
    const updateMe = vi.fn(async (change) => ({ ...me, ...change }));
    await pickNepal(updateMe);
    expect(within(box()).queryByText("What this means today")).toBeNull();
    await press("Use this zone");
    expect(await within(box()).findByText("What this means today")).toBeVisible();
    expect(updateMe).toHaveBeenCalledWith({
      // the browser may know it by its old name
      timezone: expect.stringMatching(/^Asia\/Kath?mandu$/),
    });
  });
});

describe("the list of all settings", () => {
  const list = () => screen.getByRole("region", { name: "All settings" });
  const key = () => screen.getByRole("button", { name: "All settings" });

  it("opens with its key, takes the focus, and gives it back on Escape", async () => {
    await openRoom();
    expect(key()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(key());
    expect(key()).toHaveAttribute("aria-expanded", "true");
    expect(list()).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(key()).toHaveAttribute("aria-expanded", "false"));
    expect(key()).toHaveFocus();
  });

  it("gets the focus back on the row that opened a box", async () => {
    await openRoom();
    const row = within(list()).getByRole("button", { name: /^Movement/ });
    await userEvent.click(row);
    await press("Close");
    await waitFor(() => expect(row).toHaveFocus());
  });

  it.each([
    ["one vacation", 1, true],
    ["two vacations", 2, false],
  ])("with %s, all other days are class days: %s", async (_, count, isSaid) => {
    const [first] = await recordedApi("demo").listVacations();
    const all = [
      first!,
      { ...first!, id: "summer", startDate: "2027-08-01", endDate: "2027-09-15" },
    ];
    await openRoom("", { listVacations: async () => all.slice(0, count) });
    const row = await within(list()).findByRole("button", { name: /^Vacations/ });
    await waitFor(() => expect(row).toHaveTextContent(/18 Jan/));
    expect(/All other days are class days\./.test(row.textContent!)).toBe(isSaid);
  });
});

describe("today's answer in Standard mode", () => {
  const word = /^Risky: 40h for mixed days counts only if your university confirmed it\.$/;
  /** The recorded day, with the two limits that Standard mode gives to mixed days. */
  const openLimits = async (mode: "safe" | "standard") => {
    const now = await recordedApi("demo").status();
    const binding = {
      ...now.today.binding,
      rule: "standard_total_cap" as const,
      capMinutes: 2400,
      remainingMinutes: 600,
      bufferLeftMinutes: 510,
      status: "ok" as const,
    };
    const status = {
      ...now,
      mode,
      today: { ...now.today, binding },
      currentWindow: { ...now.currentWindow, isCrossover: true },
    };
    await openRoom("#limits", { status: async () => status });
    await screen.findByText(/^Today|^What this means today/);
  };

  it("is only as good as the university's word", async () => {
    await openLimits("standard");
    expect(await within(box()).findByText(word)).toBeVisible();
  });
  it("has no such caution in Safe mode", async () => {
    await openLimits("safe");
    await settled();
    expect(within(box()).queryByText(word)).toBeNull();
  });
});
