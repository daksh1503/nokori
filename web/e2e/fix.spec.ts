import { expect, test } from "./fake-api";
import { answerOf, newsOf, openCalendar, openHome } from "./steps";

// Journey 4: putting a week over the limit right.

test("a shift is given up, the week is under the limit, and Home knows it", async ({
  page,
  api,
}) => {
  await openHome(page);
  await page.getByRole("link", { name: "Fix 4–10 Jan" }).click();
  await expect(page.getByText("Which shift can you give up? You decide.")).toBeVisible();
  await page.getByRole("button", { name: /Fri 8 Jan.*Without it: under the limit/ }).click();

  // Nothing is removed before the student says so.
  await expect(page.getByText("Remove this shift?")).toBeVisible();
  await expect(page.getByText("Then 4–10 Jan is under the limit.")).toBeVisible();
  expect(api.changes("DELETE")).toEqual([]);
  await page.getByRole("button", { name: "Remove shift" }).click();

  await expect(
    page.getByRole("heading", { name: "4–10 Jan is under the limit now" }),
  ).toBeVisible();
  await expect(page.getByText("tell your manager that you cannot work this shift")).toBeVisible();
  await expect(page.getByText("Removed: Fri 8 Jan, 17:00–22:00")).toBeVisible();
  expect(api.changes("DELETE").map((a) => a.path)).toEqual(["/api/shifts/shift-2027-01-08-1700"]);

  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("link", { name: /^Back/ }).click();
  await expect(answerOf(page)).toHaveText("No time left today");
  await expect(
    newsOf(page).getByText("Nothing is over the limit in the next 4 weeks."),
  ).toBeVisible();
});

test("Undo brings the shift back, and the problem with it", async ({ page }) => {
  await openCalendar(page, "?fix=2027-01-04");
  await page.getByRole("button", { name: /Tue 5 Jan.*Without it: under the limit/ }).click();
  await page.getByRole("button", { name: "Remove shift" }).click();
  await expect(
    page.getByRole("heading", { name: "4–10 Jan is under the limit now" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "1h over the limit 4–10 Jan" })).toBeVisible();
});

test("with the keyboard: Escape keeps the shift, then leaves Fix", async ({ page, api }) => {
  await openCalendar(page);
  await page.getByRole("button", { name: "Fix 4–10 Jan" }).focus();
  await page.keyboard.press("Enter");
  const heading = page.getByRole("heading", { name: "1h over the limit 4–10 Jan" });
  await expect(heading).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /Mon 4 Jan.*Without it/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Remove this shift?")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(heading).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Fix 4–10 Jan" })).toBeFocused();
  expect(api.changes("DELETE")).toEqual([]);
});

test.describe("when a vacation day and the 7 days from it are both over", () => {
  test.use({ account: "two-at-once" });

  for (const [link, heading] of [
    ["Fix Sun 7 Feb", "1h over the 8h limit for a vacation day Sun 7 Feb"],
    ["Fix 7–13 Feb", "5h over the limit 7–13 Feb"],
  ] as const)
    test(`"${link}" leads to its own problem`, async ({ page }) => {
      await openHome(page, /left\stoday$/);
      await page.getByRole("link", { name: link }).click();
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    });
});

test.describe("when one shift is not enough", () => {
  test.use({ account: "troubles" });

  test("Fix says so before and after the first one is removed", async ({ page }) => {
    await openCalendar(page, "?fix=2027-01-04");
    await expect(page.getByText("One shift is not enough. Which one first?")).toBeVisible();
    await page.getByRole("button", { name: /Mon 4 Jan.*Without it: still 2h over/ }).click();
    await expect(page.getByText("Then you are still 2h over the limit")).toBeVisible();
    await page.getByRole("button", { name: "Remove shift" }).click();
    await expect(page.getByRole("heading", { name: /^2h over the limit/ })).toBeVisible();
    await page
      .getByRole("button", { name: /Without it: under the limit/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Remove shift" }).click();
    await expect(page.getByRole("heading", { name: /is under the limit now$/ })).toBeVisible();
    await expect(page.getByText("tell your manager")).toBeVisible();
  });
});
