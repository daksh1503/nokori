import { expect, test } from "./fake-api";
import { mapOf, openCalendar } from "./steps";

// Journey 7: where the shifts are, and which days have time left.

test("every day says in words what its picture shows", async ({ page }) => {
  await openCalendar(page, "?date=2026-12-28");
  const day = (name: string | RegExp) => mapOf(page).getByRole("button", { name });
  await expect(
    day(/^Mon 28 Dec, today, 1 shift, 5h, 0h left\. Konbini 17:00 to 22:00$/),
  ).toBeVisible();
  await expect(day(/^Tue 5 Jan, 1 shift, 5h, 0h left, over the limit\. Ramen shop/)).toBeVisible();
  await expect(day(/^Mon 11 Jan, no shift, 3h 30m left$/)).toBeVisible();
  await expect(day(/^Mon 18 Jan, no shift, .* left, vacation day$/)).toBeVisible();
  // The night shift of 2 January ends on Sunday.
  await expect(day(/^Sat 2 Jan, .*Ramen shop 20:00 to 01:30 the next day$/)).toBeVisible();
  await expect(day(/^Sun 3 Jan, .*Ramen shop from the night before, until 01:30$/)).toBeVisible();
});

test("a tapped day names its shifts, its time left and the 7 days that decide it", async ({
  page,
}) => {
  await openCalendar(page);
  await mapOf(page)
    .getByRole("button", { name: /^Mon 11 Jan/ })
    .click();
  await expect(page.getByRole("heading", { name: "Mon 11 Jan" })).toBeVisible();
  await expect(page.getByText("3h 30m left on this day")).toBeVisible();
  await expect(
    page.getByText("23h of 28h used, 5–11 Jan. Any 7 days in a row count."),
  ).toBeVisible();
  await expect(page.getByText("No shift on this day.")).toBeVisible();
});

test("a past day tells what was worked and never a time left", async ({ page }) => {
  await openCalendar(page, "?date=2026-12-23");
  await expect(page.getByText("5h worked on this day")).toBeVisible();
  await expect(page.getByText(/left\son\sthis\sday|booked\son\sthis\sday/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Can I take a shift?" })).toHaveCount(0);
  await expect(mapOf(page).getByRole("button", { name: /^Wed 23 Dec/ })).not.toHaveAccessibleName(
    /left/,
  );
});

test("a vacation day is named with its own limits", async ({ page }) => {
  await openCalendar(page, "?date=2027-01-20");
  await expect(page.getByText("Spring break: at most 8h on a vacation day.")).toBeVisible();
  await expect(page.getByText("40h in 7 days only when all 7 are vacation days")).toBeVisible();
});

test("7 days: the engine's total for exactly those days, moved one day at a time", async ({
  page,
}) => {
  await openCalendar(page);
  await page.getByRole("radio", { name: "7 days" }).check({ force: true });
  await expect(page.getByRole("heading", { name: "4–10 Jan" })).toBeVisible();
  await expect(page.getByText("29h of 28h used, 4–10 Jan.")).toBeVisible();
  await expect(page.getByText("1h over the limit")).toBeVisible();
  await page.getByRole("button", { name: "One day later" }).click();
  await expect(page.getByRole("heading", { name: "5–11 Jan" })).toBeVisible();
  await expect(page.getByText("23h of 28h used, 5–11 Jan.")).toBeVisible();
  await page.getByRole("button", { name: /^Ramen shop, Tue 5 Jan, 17:00–22:00$/ }).click();
  await expect(page.getByRole("dialog", { name: "Change a shift" })).toBeVisible();
});

test("the keyboard walks over the map, opens a day and closes it again", async ({ page }) => {
  await openCalendar(page);
  const day = (name: RegExp) => mapOf(page).getByRole("button", { name });
  await day(/^Mon 28 Dec, today/).focus();
  await page.keyboard.press("ArrowDown");
  await expect(day(/^Mon 4 Jan/)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(day(/^Tue 5 Jan/)).toBeFocused();
  await page.keyboard.press("End");
  await expect(day(/^Sun 10 Jan/)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Sun 10 Jan" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Sun 10 Jan" })).toHaveCount(0);
  await expect(day(/^Sun 10 Jan/)).toBeFocused();
});

test.describe("with several problems", () => {
  test.use({ account: "troubles" });

  test("each is named beside the map, and a day over its 8h by the day", async ({ page }) => {
    await openCalendar(page);
    for (const name of [
      "8h over the limit 3–9 Jan",
      "2h over the limit 26 Jan–1 Feb",
      "1h over the 8h limit for a vacation day Sun 7 Feb",
    ])
      await expect(page.getByRole("heading", { name })).toBeVisible();
    await expect(
      mapOf(page).getByRole("button", { name: /^Sun 7 Feb, .*over the limit, vacation day/ }),
    ).toBeVisible();
  });
});
