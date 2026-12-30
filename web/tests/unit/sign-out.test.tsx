import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SignOutButton } from "@/components/frame/sign-out-button";
import { Sheet } from "@/components/ui/sheet";
import { ApiError, type User } from "@/lib/api";
import { useQuery } from "@/lib/query";

import { renderApp } from "../render";

const isMarked = () => JSON.stringify(window.history.state ?? {}).includes("nokoriLayers");
const replace = vi.hoisted(() => vi.fn());
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace }) }));

/** Like the app: without a session, what belongs to it is gone, the box in the room too. */
function Room() {
  const me = useQuery("me", (api) => api.me());
  if (!me.data) return null;
  return (
    <Sheet open onOpenChange={() => {}} title="Name">
      <SignOutButton />
    </Sheet>
  );
}

const open = (logout: () => Promise<void>) =>
  renderApp(<Room />, { me: async () => ({ id: "u1" }) as User, logout });

const pressSignOut = async () => {
  const key = await screen.findByRole("button", { name: "Sign out" });
  await act(() => new Promise((r) => setTimeout(r, 60))); // the box has its entry in the history
  expect(isMarked()).toBe(true);
  await userEvent.click(key);
};

describe("signing out", () => {
  afterEach(() => replace.mockReset());

  it("ends the session, and leaves only after the box has taken its entry along", async () => {
    const logout = vi.fn(async () => {});
    const marked: boolean[] = [];
    replace.mockImplementation(() => marked.push(isMarked()));
    open(logout);
    await pressSignOut();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(logout).toHaveBeenCalledOnce();
    // Before that, the browser's own step back would call the visit off.
    expect(marked).toEqual([false]);
  });

  it("is done as well when the session was over already", async () => {
    open(vi.fn(() => Promise.reject(new ApiError(401, "unauthorized", "no session"))));
    await pressSignOut();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });

  it("says when it did not work, stays, and tries again on request", async () => {
    const logout = vi.fn(async () => {}).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    open(logout);
    await pressSignOut();
    const message = await screen.findByText(/^You are still signed in\./);
    expect(message).toHaveTextContent("Can't reach Nokori. Check your connection.");
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign out", hidden: true })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again", hidden: true }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(logout).toHaveBeenCalledTimes(2);
  });
});
