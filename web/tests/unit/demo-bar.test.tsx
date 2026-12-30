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
const plain = (text: string | null) => text?.replace(/\u00a0/g, " ");

it.each([
  ["Asia/Tokyo", "Demo: ends Tue 29 Dec, 22:40"],
  ["Pacific/Auckland", "Demo: ends Wed 30 Dec, 02:40"],
])("says when the demo ends on the clock of %s", (timezone, words) => {
  open({ timezone, demoExpiresAt: "2026-12-29T13:40:00Z" });
  expect(plain(screen.getByText(/^Demo/).textContent)).toBe(words);
  expect(screen.getByRole("button", { name: "End demo" })).toBeInTheDocument();
});

it("says how long a demo lasts when its end is not known", () => {
  open({});
  expect(screen.getByText("Demo: data resets in 24 hours")).toBeInTheDocument();
});
