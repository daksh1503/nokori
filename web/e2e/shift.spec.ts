import { expect, test } from "./fake-api";
import { openBoard, openCalendar, openHome, pickDay, sentence, typeTimes } from "./steps";

// Journey 6: adding, changing and removing a shift.

test("a shift over another one cannot be saved, and the one in the way is named", async ({
  page,
  api,
}) => {
  await openHome(page);
  const board = await openBoard(page);
  await board.getByRole("button", { name: "Add a shift" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a shift" });
  await pickDay({ page, api, sheet }, /^Thu 31 Dec/);
  await typeTimes({ page, api, sheet }, "19:00", "21:00");
  await expect(sentence(sheet, "You already work then:").first()).toBeVisible();
  await expect(sheet.getByText("Thu 31 Dec, 18:00–22:00")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Add this shift" })).toBeDisabled();
});

test("a shift over the limit can only be added under its own name", async ({ page, api }) => {
  await openHome(page);
  await (await openBoard(page)).getByRole("button", { name: "Add a shift" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a shift" });
  await pickDay({ page, api, sheet }, /^Wed 30 Dec/);
  await typeTimes({ page, api, sheet }, "09:00", "12:00");
  await expect(sheet.getByText("シフトに入れません")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Add it anyway, over the limit" })).toBeEnabled();
  await expect(sheet.getByRole("button", { name: "Add this shift" })).toHaveCount(0);
});

test("changed from the board: checked without its old hours, saved, and back on the board", async ({
  page,
  api,
}) => {
  await openHome(page);
  const board = await openBoard(page);
  await board.getByRole("button", { name: /^Tue 5 Jan 17:00–22:00/ }).click();
  const sheet = page.getByRole("dialog", { name: "Change a shift" });
  await expect(sheet.getByRole("textbox", { name: "Start" })).toHaveValue("17:00");
  await typeTimes({ page, api, sheet }, "18:00", "20:30");
  await expect(sheet.getByText("You already work then:")).toHaveCount(0);
  await expect(
    sentence(sheet, "With this shift, 4–10 Jan would be 26h 30m.").first(),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "Save the change" }).click();

  await expect(page.getByText("Changed: Tue 5 Jan, 18:00–20:30")).toBeVisible();
  await expect(board.getByRole("button", { name: /^Tue 5 Jan 18:00–20:30/ })).toBeVisible();
  await expect(board.getByRole("link", { name: /^Fix/ })).toHaveCount(0);
  const [change] = api.changes("PATCH");
  expect(change?.path).toBe("/api/shifts/shift-2027-01-05-1700");
  expect(change?.body).toMatchObject({ start: "18:00", end: "20:30" });
  const checks = api.asked.filter((a) => a.path === "/api/check-shift");
  expect(checks.length).toBeGreaterThan(0);
  for (const { body } of checks)
    expect(body).toMatchObject({ excludeShiftId: "shift-2027-01-05-1700" });
});

test("removed only after a question, and Undo brings it back", async ({ page, api }) => {
  await openHome(page);
  const board = await openBoard(page);
  await board.getByRole("button", { name: /^Fri 8 Jan/ }).click();
  await page.getByRole("button", { name: "Remove shift" }).click();
  await expect(page.getByText("Remove this shift?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep it" })).toBeFocused();
  expect(api.changes("DELETE")).toEqual([]);
  await page.getByRole("button", { name: "Remove shift" }).click();
  await expect(board.getByRole("button", { name: /^Fri 8 Jan/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(board.getByRole("button", { name: /^Fri 8 Jan 17:00–22:00/ })).toBeVisible();
  await expect(board.getByRole("link", { name: "Fix 4–10 Jan" })).toBeVisible();
});

test("a shift already worked goes into the record, without a yes or a no", async ({ page }) => {
  await openCalendar(page, "?date=2026-12-24");
  await page.getByRole("button", { name: "Add to your record" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a shift" });
  await expect(sheet.getByText("In the past", { exact: true })).toBeVisible();
  await expect(sheet.getByText("シフトに入れます")).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "Add to your record" })).toBeEnabled();
});

test("N opens a new shift", async ({ page }) => {
  await openHome(page);
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog", { name: "Add a shift" })).toBeVisible();
});
