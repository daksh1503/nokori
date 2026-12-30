import { expect, test } from "./fake-api";
import { answerOf } from "./steps";

test("signing out at the door of the room ends at the way in", async ({ page, api }) => {
  await page.goto("/en/settings/");
  await expect(answerOf(page)).toHaveText("My room");
  await page.locator('nav [data-thing="leave"]').click();
  const box = page.getByRole("dialog", { name: "Sign out" });
  await box.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.getByRole("button", { name: "Try the demo" }).first()).toBeVisible();
  expect(api.changes("POST").map((a) => a.path)).toEqual(["/api/auth/logout"]);
  await page.goto("/en/home/");
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.getByText("Please sign in or try the demo first.")).toBeVisible();
});
