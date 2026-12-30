import { expect, test, type Page } from "@playwright/test";

import { plusDays, today } from "./fake-api";

// "Try the demo" with the real engine in the browser (public/demo), under the
// production Content-Security-Policy, on a site that has no API at all.

/** Requests to an API. Who is signed in is asked once, before a demo starts. */
let asked: string[];
let problems: string[];

const tryDemo = async (page: Page) => {
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page).toHaveURL(/\/en\/home\/$/);
  // Said by the rules engine about the sample shifts.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 week goes over the limit.");
};
async function startDemo(page: Page) {
  await page.goto("/en/");
  await tryDemo(page);
}
/** On phones it opens from the dock or the rail alike. */
const goTo = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).filter({ visible: true }).first().click();

test.beforeEach(({ page }) => {
  asked = [];
  problems = [];
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    if (pathname.startsWith("/api/")) asked.push(pathname);
  });
  page.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) problems.push(m.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
});
test.afterEach(() => expect(problems).toEqual([]));

test("the demo works without a server: hours, a check, a new shift and a fixed week", async ({
  page,
}) => {
  await startDemo(page);
  asked = [];
  await expect(page.getByText("Demo mode: resets when you refresh.")).toBeVisible();

  // The demo works 17:00–22:00 today, so this cannot be done.
  await page.getByRole("button", { name: "Can I take this shift?" }).first().click();
  const check = page.getByRole("dialog", { name: "Can I take this shift?" });
  await check.getByLabel("Date").fill(today());
  await check.getByLabel("Start").fill("18:00");
  await check.getByLabel("End").fill("21:00");
  await expect(check.getByTestId("reading")).toContainText("You already work then");
  // The next day that is safe, found by the engine.
  await check.getByRole("button", { name: /^Same times on / }).click();
  await expect(check.getByTestId("reading")).toContainText("Closest limit:");
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: /^Fix / }).click();
  const list = page.getByRole("region", { name: "Shifts you could remove" });
  await list
    .getByRole("button", { name: /^Remove / })
    .first()
    .click();
  await list.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText(/^Fixed: /)).toBeVisible();
  await page.getByRole("status").getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Add shift" }).first().click();
  const add = page.getByRole("dialog", { name: "Add shift" });
  await add.getByLabel("Date").fill(plusDays(today(), 18)); // after the sample shifts
  await add.getByLabel("Start").fill("10:00");
  await add.getByLabel("End").fill("12:00");
  await expect(add.getByTestId("reading")).toContainText("Safe to take");
  await add.getByRole("button", { name: "Save shift" }).click();
  await expect(page.getByText("Shift saved.")).toBeVisible();

  // The change is still there on another page: one demo, one memory.
  await goTo(page, "Home");
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText("goes over the limit");
  await goTo(page, "Settings");
  await expect(page.getByRole("button", { name: /Konbini/ })).toBeVisible();
  expect(asked, "requests to a server").toEqual([]);
});

test("nothing of the demo is kept in the browser", async ({ page }) => {
  await startDemo(page);
  // Cookies, localStorage and IndexedDB.
  const kept = await page.context().storageState({ indexedDB: true });
  expect(kept).toEqual({ cookies: [], origins: [] });
});

test("a refresh leads back to the landing page, where a new demo can start", async ({ page }) => {
  await startDemo(page);
  await page.reload();
  await expect(page).toHaveURL(/\/en\/$/);
  await tryDemo(page);
});

test("after the demo is left, the server is asked again", async ({ page }) => {
  await startDemo(page);
  asked = [];
  await page.getByRole("button", { name: "Leave demo" }).click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect.poll(() => asked).toContain("/api/me");
  expect(asked.filter((path) => path !== "/api/me")).toEqual([]);
  await tryDemo(page);
});

test("the engine is downloaded once while the page is read, and the tap uses it", async ({
  page,
}) => {
  let downloads = 0;
  await page.route("**/demo/api.wasm.gz", (route) => (downloads++, route.continue()));
  const engine = page.waitForResponse((r) => r.url().endsWith("/demo/api.wasm.gz") && r.ok());
  await page.goto("/en/");
  await engine;
  await tryDemo(page);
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
  await expect.poll(() => asked).toContain("/api/status");
  await page.waitForTimeout(1500); // longer than the landing page waits
  expect(files.filter((f) => f.startsWith("/demo/"))).toEqual([]);
});

test("when the engine cannot be loaded, the landing page says so, and it can be tried again", async ({
  page,
}) => {
  await page.route("**/demo/api.wasm.gz", (route) => route.abort());
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't start the demo" })).toHaveText(
    "Couldn't start the demo. Please try again.",
  );
  await page.unroute("**/demo/api.wasm.gz");
  await tryDemo(page);
});
