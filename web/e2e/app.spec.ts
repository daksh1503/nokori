import { expect, test, type Page } from "@playwright/test";

import { fakeApi, today } from "./fake-api";

async function startDemo(page: Page) {
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page).toHaveURL(/\/en\/home\/$/);
  await expect(page.getByRole("heading", { name: "Your 4 weeks" })).toBeVisible();
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
}

test.describe("signed in with the demo", () => {
  test("dashboard answers whether the next 4 weeks are OK", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "All 4 weeks are under the limit." }),
    ).toBeVisible();
    // The board shows how much room there is today (23h 30m used of 28h),
    // naming the limit and the dates it comes from.
    await expect(
      page.getByText(/^Room today: 4h 30m\. 28h limit for any 7 days\. Tightest 7 days: /),
    ).toBeAttached();
    // Four stations, one per week, each the tightest 7 days of its week.
    const line = page
      .getByRole("list")
      .filter({ has: page.getByRole("link", { name: /to spare/ }) });
    await expect(line.getByRole("link")).toHaveCount(4);
    await expect(line.getByRole("link").first()).toHaveAccessibleName(
      /23h 30m of 28h\. 4h 30m to spare/,
    );
    // The route has a stop for each of the next 7 days.
    const route = page.getByRole("region", { name: "This week's route" });
    await expect(route.getByRole("link")).toHaveCount(7);
    await expect(page.getByText("Demo mode: data resets in 24 hours.")).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("adding a shift warns about overlaps and saves a free slot", async ({ page }) => {
    const api = await fakeApi(page);
    await startDemo(page);
    await page.getByRole("button", { name: "Add shift" }).first().click();
    const sheet = page.getByRole("dialog", { name: "Add shift" });
    await expect(sheet).toBeVisible();

    // The demo already has 17:00–22:00 today.
    await sheet.getByLabel("Start").fill("18:00");
    await sheet.getByLabel("End").fill("21:00");
    await expect(sheet.getByText("You already work then")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Save shift" })).toBeDisabled();

    await sheet.getByLabel("Start").fill("09:00");
    await sheet.getByLabel("End").fill("11:00");
    await expect(sheet.getByText("Safe to take")).toBeVisible();
    await sheet.getByRole("button", { name: "Save shift" }).click();
    await expect(page.getByText("Shift saved.")).toBeVisible();
    expect(api.requests.some((r) => r.method === "POST" && r.path === "/api/shifts")).toBe(true);
  });

  test("Can I take this shift? gives a verdict and the max safe length", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.getByRole("button", { name: "Can I take this shift?" }).first().click();
    const sheet = page.getByRole("dialog", { name: "Can I take this shift?" });
    await sheet.getByLabel("Date").fill(today());
    await sheet.getByLabel("Start").fill("06:00");
    await sheet.getByLabel("End").fill("10:00");
    await expect(sheet.getByText("Legal, but tight")).toBeVisible();
    await expect(sheet.getByText("3h", { exact: true })).toBeVisible();
    await sheet.getByRole("button", { name: "Use the max safe length" }).click();
    await expect(sheet.getByLabel("End")).toHaveValue("09:00");
    await expect(sheet.getByText("Safe to take")).toBeVisible();
  });

  test("calendar shows the month and opens a day's shift", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.goto("/en/calendar/");
    await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
    await expect(page.getByRole("button", { name: /5h worked/ }).first()).toBeVisible();
    // Weeks under the limit carry a teal line too, so a fixed week doesn't go blank.
    await expect(page.getByText("Week with room to spare")).toBeVisible();
    await noHorizontalScroll(page);
    await page.getByText("Week", { exact: true }).click();
    await page
      .getByRole("button", { name: /Konbini/ })
      .first()
      .click();
    await expect(page.getByRole("dialog", { name: "Edit shift" })).toBeVisible();
  });

  test("editing a shift saves the new times", async ({ page }) => {
    const api = await fakeApi(page);
    await startDemo(page);
    await page.goto("/en/calendar/?view=week");
    await page.getByRole("button", { name: /Konbini.*17:00–22:00/ }).click();
    const sheet = page.getByRole("dialog", { name: "Edit shift" });
    await expect(sheet.getByLabel("Start")).toHaveValue("17:00");

    await sheet.getByLabel("Start").fill("18:00");
    await sheet.getByLabel("End").fill("20:30");
    // The shift is checked without counting its old hours, so it doesn't overlap itself.
    await expect(sheet.getByText("Safe to take")).toBeVisible();
    await sheet.getByRole("button", { name: "Save shift" }).click();

    await expect(page.getByText("Shift saved.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Konbini.*18:00–20:30/ })).toBeVisible();
    const patch = api.requests.find((r) => r.method === "PATCH");
    expect(patch?.path).toBe("/api/shifts/s1");
    expect(patch?.body).toMatchObject({ start: "18:00", end: "20:30" });
    expect(api.requests.find((r) => r.path === "/api/check-shift" && r.body)?.body).toMatchObject({
      excludeShiftId: "s1",
    });
  });

  test("a fixed week confirms it is safe and drops the fixing outline", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.goto(`/en/calendar/?date=${today()}&fix=${today()}`);
    // The fake outlook is under the limit everywhere, so the banner confirms the fix.
    await expect(page.getByRole("status").filter({ hasText: /Fixed: .* is safe\./ })).toBeVisible();
    await expect(page.getByText("Week you're fixing")).toHaveCount(0);
  });

  test("settings lists jobs and the time zone", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.goto("/en/settings/");
    await expect(page.getByText("Asia/Tokyo")).toBeVisible();
    await expect(page.getByRole("button", { name: /Konbini/ })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Safe/ })).toBeChecked();
    await expect(page.getByText("Recommended")).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("signing out returns to the landing page", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.getByRole("button", { name: "Leave demo" }).click();
    await expect(page).toHaveURL(/\/en\/$/);
  });
});

test("signed-out visitors are sent from the app to the landing page", async ({ page }) => {
  await fakeApi(page);
  await page.goto("/en/home/");
  await expect(page).toHaveURL(/\/en\/$/);
});

test("N opens a new shift on desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcuts are for desktop");
  await fakeApi(page);
  await startDemo(page);
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog", { name: "Add shift" })).toBeVisible();
});
