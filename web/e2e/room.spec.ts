import { expect, test } from "./fake-api";
import { answerOf, openHome } from "./steps";

// The student's room: every setting, and what a change of it does.

const settings = "/en/settings/";

test("every setting stands in the list with what is set now", async ({ page }) => {
  await page.goto(settings);
  const list = page.getByRole("region", { name: "All settings" });
  for (const row of [
    /^Jobs 2 jobs (Konbini Ramen shop|Ramen shop Konbini)$/,
    /^Vacations 18 Jan–16 Feb Spring break\. All other days are class days\./,
    /^Work permit Yes/,
    /^Limit mode Safe 28h in any 7 days with a class day in them\./,
    /^Safety buffer 1h 30m/,
    /^Day or night Match device/,
    /^Movement On/,
    /^Time zone Asia\/Tokyo, GMT\+9 The work rules are always Japan’s\./,
    /^Name Demo student/,
  ])
    await expect(list.getByRole("button", { name: row })).toBeVisible();
  // The law can be read, not changed.
  await expect(
    list.getByText("40h in a vacation week, 8h a vacation day. Fixed by law."),
  ).toBeVisible();
  await expect(list.getByRole("button", { name: /^The law/ })).toHaveCount(0);
});

test("a larger buffer changes the hours on Home", async ({ page, api }) => {
  await page.goto(settings);
  await page.getByRole("button", { name: /^Safety buffer 1h 30m/ }).click();
  const box = page.getByRole("dialog", { name: "Safety buffer" });
  await box.getByRole("button", { name: "More buffer" }).click();
  await box.getByRole("button", { name: "Save", exact: true }).click();
  await expect(box.getByText("Saved", { exact: true })).toBeVisible();
  expect(api.changes("PUT")[0]?.body).toMatchObject({ safetyBufferMinutes: 120, mode: "safe" });
  await box.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.getByText("Work again from Mon 11 Jan: up to 3h.")).toBeVisible();
});

test("Standard mode is called risky and asks for the university first", async ({ page, api }) => {
  await page.goto(settings);
  await page.getByRole("button", { name: /^Limit mode Safe/ }).click();
  const box = page.getByRole("dialog", { name: "Limit mode" });
  await expect(box.getByRole("button", { name: /^Safe Recommended/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await box.getByRole("button", { name: /^Standard Risky/ }).click();
  await expect(box.getByText("Confirm with your university first")).toBeVisible();
  await box.getByRole("button", { name: "Keep Safe" }).click();
  expect(api.changes("PUT")).toEqual([]);
});

test("movement can be stopped on Home; the choice stays, also in the room", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "Movement: on" }).click();
  await expect(page.getByRole("button", { name: "Movement: off" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  await page.reload();
  await expect(page.getByRole("button", { name: "Movement: off" })).toBeVisible();
  await page.goto(settings);
  await expect(page.getByRole("button", { name: /^Movement Off/ })).toBeVisible();
});

test("with movement off nothing on Home moves by itself", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "Movement: on" }).click();
  const street = page.locator("canvas").first();
  // whatever was still under way comes to its end first
  await page.waitForTimeout(500);
  const before = await street.screenshot();
  await page.waitForTimeout(1500);
  expect((await street.screenshot()).equals(before)).toBe(true);
});

test("night is chosen on Home and is there again after a reload", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "Day. Change to night" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Night. Change to day" })).toBeVisible();
});

test.describe("when the device asks for less movement", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the town stands still, and everything still works", async ({ page }) => {
    await openHome(page);
    await expect(
      page.getByRole("button", { name: /^Movement: off\. Your device asks/ }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Fix 4–10 Jan" }).click();
    await expect(page.getByRole("heading", { name: "1h over the limit 4–10 Jan" })).toBeVisible();
    await page.getByRole("link", { name: "Back" }).click();
    await expect(answerOf(page)).toHaveText("No time left today");
  });
});
