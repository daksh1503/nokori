import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { DemoBar } from "@/components/frame/demo-bar";
import { UserContext } from "@/components/frame/user";
import type { User } from "@/lib/api";

import { renderApp } from "../render";

vi.mock("@/i18n/navigation", () => ({ usePathname: () => "/home", useRouter: () => ({}) }));

const open = (user: Partial<User>) =>
  renderApp(
    <UserContext.Provider value={{ isDemo: true, timezone: "Asia/Tokyo", ...user } as User}>
      <DemoBar />
    </UserContext.Provider>,
  );

it("says that a refresh resets the demo, and leads out of it", () => {
  open({});
  expect(screen.getByText("Demo: resets when you refresh")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "End demo" })).toBeInTheDocument();
});
