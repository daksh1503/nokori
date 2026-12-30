import { expect, test, type Page } from "@playwright/test";

import { NOW } from "./accounts";
import { answerOf, openBoard, openCheck } from "./steps";

// "Try the demo" with the real engine in the browser (public/demo), under the
// production Content-Security-Policy, on a site that has no API at all.

/** Requests to an API: a demo must not make any. */
let asked: string[];
let problems: string[];

async function startDemo(page: Page) {
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page).toHaveURL(/\/en\/home\/$/);
}

test.beforeEach(async ({ page }) => {
  asked = [];
  problems = [];
  await page.clock.setFixedTime(new Date(NOW));
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    if (pathname.startsWith("/api/") && pathname !== "/api/me") asked.push(pathname);
  });
  page.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) problems.push(m.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
});
test.afterEach(() => {
  expect(asked, "requests to a server").toEqual([]);
  expect(problems).toEqual([]);
});

test("the demo works without a server: hours, a check, and a shift that is added", async ({
  page,
}) => {
  await startDemo(page);
  await expect(answerOf(page)).toHaveText("No time left today");
  await expect(page.getByText("Demo: resets when you refresh")).toBeVisible();

  const check = await openCheck(page);
  await check.getByRole("button", { name: "Check these times" }).click();
  await expect(check.getByText("シフトに入れません")).toBeVisible();
  await expect(
    check.getByText("With this shift, 25–31 Dec would be 32h. The limit is 28h."),
  ).toBeVisible();

  await check.getByRole("button", { name: "Try Tue 12 Jan, same times" }).click();
  await check.getByRole("button", { name: "Add this shift" }).click();
  await expect(check.getByText("Which job?")).toBeVisible();
  await check.getByRole("button", { name: "Add this shift" }).click();
  await expect(page.getByText("Added: Tue 12 Jan, 17:00–22:00")).toBeVisible();
  const board = await openBoard(page);
  await expect(board.getByRole("button", { name: /^Tue 12 Jan 17:00–22:00/ })).toBeVisible();
});

test("a refresh ends the demo, and the landing page offers a new one", async ({ page }) => {
  await startDemo(page);
  await page.reload();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.getByText("Please sign in or try the demo first.")).toBeVisible();
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(answerOf(page)).toHaveText("No time left today");
});

const engineIn = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith("/demo/api.wasm.gz") && r.ok());

test("the engine is downloaded while the page is read, once, and the tap uses it", async ({
  page,
}) => {
  let downloads = 0;
  await page.route("**/demo/api.wasm.gz", (route) => (downloads++, route.continue()));
  const engine = engineIn(page);
  await page.goto("/en/");
  await engine;
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(answerOf(page)).toHaveText("No time left today");
  expect(downloads).toBe(1);
});

test("somebody who is signed in never downloads the engine", async ({ page }) => {
  const files: string[] = [];
  page.on("request", (r) => files.push(new URL(r.url()).pathname));
  const user = { id: "u1", isDemo: false, email: "a@example.com", timezone: "Asia/Tokyo" };
  await page.route("**/api/**", (route) => {
    const isMe = route.request().url().endsWith("/api/me");
    return isMe ? route.fulfill({ json: { user } }) : route.fulfill({ status: 500, body: "{}" });
  });
  await page.goto("/en/");
  await expect(page).toHaveURL(/\/en\/home\/$/);
  await page.waitForTimeout(1500); // longer than the landing page waits
  expect(files.filter((f) => f.startsWith("/demo/"))).toEqual([]);
  asked = []; // this one is meant to ask the server
});

test("when the engine cannot be loaded, the landing page says so", async ({ page }) => {
  await page.route("**/demo/api.wasm.gz", (route) => route.abort());
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page.getByText("Couldn't start the demo. Please try again.").first()).toBeVisible();
});
