import { render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthGate } from "@/components/app-shell";
import { SessionEnded } from "@/components/frame/session-ended";
import type { User } from "@/lib/api";
import { DataProvider, useApi, useQuery } from "@/lib/query";
import messages from "@/messages/en.json";

const replace = vi.hoisted(() => vi.fn());
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/home",
}));
vi.mock("@/components/town/town", () => ({
  useDoor: () => {},
  useTown: () => ({ go: () => {} }),
  TownLink: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const refused = () => json(401, { error: { code: "unauthorized", message: "no session" } });

function Jobs() {
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const api = useApi();
  return (
    <button onClick={() => void api.deleteShift("s1").catch(() => {})}>
      {jobs.data ? "jobs are here" : "no jobs"}
    </button>
  );
}

/** A server whose session can end. */
function open(user: Partial<User> | null) {
  const server = { hasSession: user !== null, asked: 0 };
  vi.stubGlobal("fetch", async (url: string) => {
    const isMe = String(url).endsWith("/api/me");
    if (isMe) server.asked += 1;
    if (!server.hasSession) return refused();
    return isMe ? json(200, { user }) : json(200, { jobs: [] });
  });
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      <DataProvider>
        <AuthGate>
          <Jobs />
        </AuthGate>
        <SessionEnded />
      </DataProvider>
    </NextIntlClientProvider>,
  );
  return server;
}

describe("when the session has ended", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    replace.mockClear();
  });

  it.each([
    [true, /Your demo has ended/],
    [false, /Please sign in again/],
  ])("a refused request leads to the way in (demo: %s)", async (isDemo, sentence) => {
    const server = open({ id: "u1", isDemo });
    const key = await screen.findByRole("button", { name: "jobs are here" });
    expect(replace).not.toHaveBeenCalled();
    server.hasSession = false;
    key.click();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.queryByText("jobs are here")).toBeNull();
    expect(server.asked).toBe(2);
  });

  it("a site without an API behind it is the same as not being signed in", async () => {
    vi.stubGlobal("fetch", async () => new Response("<h1>Not found</h1>", { status: 404 }));
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
        <DataProvider>
          <AuthGate>
            <Jobs />
          </AuthGate>
          <SessionEnded />
        </DataProvider>
      </NextIntlClientProvider>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(screen.getByText(/Please sign in or try the demo first/)).toBeInTheDocument();
  });

  it("someone who was never signed in is asked to do that first", async () => {
    open(null);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(screen.getByText(/Please sign in or try the demo first/)).toBeInTheDocument();
  });
});
