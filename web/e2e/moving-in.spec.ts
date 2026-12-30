import type { Page } from "@playwright/test";

import { expect, test } from "./fake-api";
import { answerOf, newsOf } from "./steps";

// Journey 2: the first sign-in, in four steps.

test.use({ account: "new", signedIn: false });

const savedNote = (page: Page) =>
  page.getByRole("main").getByRole("status").filter({ hasText: "Saved" });

test("a new student answers four short questions and stands in the street", async ({
  page,
  api,
}) => {
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page).toHaveURL(/\/en\/onboarding\/$/);

  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  // Nothing is chosen for the student: "Next" alone does not go on.
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Choose one, or skip this step.")).toBeVisible();
  await page.getByRole("radio", { name: /^Yes, I have a work permit/ }).check({ force: true });
  await expect(savedNote(page)).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  await expect(answerOf(page)).toHaveText("Where do you work?");
  await expect(answerOf(page)).toBeFocused();
  await page.getByRole("textbox", { name: "Job name" }).fill("Konbini");
  await page.getByRole("spinbutton", { name: /^Hourly wage/ }).fill("1200");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Konbini/ })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  await expect(answerOf(page)).toHaveText("When is your long vacation?");
  await expect(page.getByText("Immigration checks against your university")).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();

  await expect(answerOf(page)).toHaveText("How much do you keep free?");
  await page.getByRole("radio", { name: "2h", exact: true }).check({ force: true });
  await expect(savedNote(page)).toBeVisible();
  await page.getByRole("button", { name: "Go into town" }).click();

  await expect(page).toHaveURL(/\/en\/home\/$/);
  await expect(answerOf(page)).toHaveText("24h+ left today");
  await expect(newsOf(page).getByRole("heading", { name: "No shifts yet" })).toBeVisible();
  expect(api.changes("PATCH")[0]?.body).toEqual({ permitStatus: "comprehensive" });
  expect(api.changes("PUT")[0]?.body).toMatchObject({ safetyBufferMinutes: 120 });
});

test("the browser's Back goes one step back and keeps what was typed", async ({ page }) => {
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.getByRole("textbox", { name: "Job name" }).fill("Bakery");
  await page.goBack();
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("textbox", { name: "Job name" })).toHaveValue("Bakery");
});

test("'Not yet' is remembered: without a permit no hour is promised", async ({ page }) => {
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await page.getByRole("radio", { name: /^Not yet/ }).check({ force: true });
  await expect(savedNote(page)).toBeVisible();
  await page.getByRole("button", { name: "Finish later" }).click();
  await expect(page).toHaveURL(/\/en\/home\/$/);
  await expect(answerOf(page)).toHaveText("No work permit yet");
  await expect(page.getByText(/\d+h/)).toHaveCount(0);
});
