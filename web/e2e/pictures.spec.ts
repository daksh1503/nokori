import type { Page } from "@playwright/test";

import { expect, test } from "./fake-api";
import { answerOf, openBoard, openCalendar, openCheck, openHome } from "./steps";

// A picture never carries a fact alone: screen readers skip every drawing.

/** Drawings that a screen reader would come across. */
async function drawingsRead(page: Page) {
  await expect(page.locator("canvas").first()).toBeAttached();
  return page
    .locator("canvas, svg, img")
    .evaluateAll((all) =>
      all.filter((e) => !e.closest('[aria-hidden="true"]')).map((e) => e.outerHTML),
    );
}

test("the drawings of the app are hidden from screen readers", async ({ page }) => {
  await openHome(page);
  expect(await drawingsRead(page)).toEqual([]);
  await openCheck(page);
  expect(await drawingsRead(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await openBoard(page);
  expect(await drawingsRead(page)).toEqual([]);
  await openCalendar(page);
  expect(await drawingsRead(page)).toEqual([]);
  await page.goto("/en/settings/");
  await expect(answerOf(page)).toHaveText("My room");
  expect(await drawingsRead(page)).toEqual([]);
  await page.goto("/en/onboarding/");
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  expect(await drawingsRead(page)).toEqual([]);
});

test.describe("before signing in", () => {
  test.use({ signedIn: false });
  test("so are those of the landing page", async ({ page }) => {
    await page.goto("/en/");
    await page.getByText("Nokori means what is left").scrollIntoViewIfNeeded();
    expect(await drawingsRead(page)).toEqual([]);
  });
});
