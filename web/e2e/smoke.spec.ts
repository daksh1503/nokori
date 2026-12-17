import { expect, test } from "@playwright/test";

import messages from "../messages/en.json" with { type: "json" };

test("landing page renders in English with the disclaimer", async ({ page }) => {
  await page.goto("/en/");
  await expect(page).toHaveTitle(messages.Metadata.title);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { level: 1, name: messages.Landing.headline }),
  ).toBeVisible();
  await expect(page.getByText(messages.Common.disclaimer)).toBeVisible();
});

test("bare / redirects to the default locale", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/en\/$/);
});

test("page has no horizontal scroll", async ({ page }) => {
  await page.goto("/en/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
