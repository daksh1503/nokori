import type { Page } from "@playwright/test";

import { expect, test } from "./fake-api";
import { answerOf, openBoard, openCalendar, openCheck, openHome, pickDay, sentence } from "./steps";

// No connection, no answer, a slow one, or a session that is over: no old hours, and no Yes.

const AMOUNT = /\d+h/;
const YES = "シフトに入れます";

/** Removes a shift from the board, so that every screen has to ask for its hours again. */
async function removeOne(page: Page) {
  const board = await openBoard(page);
  await board.getByRole("button", { name: /^Fri 8 Jan/ }).click();
  await page.getByRole("button", { name: "Remove shift" }).click();
  await page.getByRole("button", { name: "Remove shift" }).click();
  await expect(page.getByText("Removed: Fri 8 Jan")).toBeVisible();
  return board;
}

for (const { network, title } of [
  { network: "offline", title: "No connection" },
  { network: "failing", title: "No answer" },
] as const)
  test(`${network} at the start: says so, warns, and comes back on request`, async ({
    page,
    api,
  }) => {
    api.setNetwork(network);
    await page.goto("/en/home/");
    await expect(answerOf(page)).toHaveText(title);
    await expect(page.getByText("do not say yes to a new shift")).toBeVisible();
    await expect(page.getByText(AMOUNT)).toHaveCount(0);
    api.setNetwork("fine");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(answerOf(page)).toHaveText("No time left today");
  });

test("Home shows no old hours after a change whose new hours do not come", async ({
  page,
  api,
}) => {
  await openHome(page);
  api.setNetwork("silent");
  const board = await removeOne(page);
  await expect(board.getByText("Counting again")).toBeVisible();
  await expect(board.getByText("over the limit")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(answerOf(page)).toHaveText("Counting again");
  await expect(page.getByRole("main").getByText(AMOUNT)).toHaveCount(0);
  api.setNetwork("fine");
  await expect(answerOf(page)).toHaveText("No time left today");
  await expect(page.getByText("Nothing is over the limit in the next 4 weeks.")).toBeVisible();
});

test("Home warns when the new hours fail, until they are here", async ({ page, api }) => {
  await openHome(page);
  api.setNetwork("failing");
  await removeOne(page);
  await page.keyboard.press("Escape");
  await expect(answerOf(page)).toHaveText("Hours not loaded");
  const warning = page.getByRole("alert").filter({ hasText: "These hours may be out of date" });
  await expect(warning).toBeVisible();
  await expect(page.getByRole("main").getByText(AMOUNT)).toHaveCount(0);
  api.setNetwork("fine");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Nothing is over the limit in the next 4 weeks.")).toBeVisible();
});

test("the calendar takes its signs down when the new hours fail", async ({ page, api }) => {
  await openCalendar(page, "?fix=2027-01-04");
  await page.getByRole("button", { name: /Fri 8 Jan.*Without it/ }).click();
  api.setNetwork("failing");
  await page.getByRole("button", { name: "Remove shift" }).click();
  await expect(page.getByRole("heading", { name: "These hours may be out of date" })).toBeVisible();
  await expect(
    page.getByText(/could\snot\sbe\sloaded.\sUntil\sthis\sworks,\sdo\snot\ssay\syes/),
  ).toBeVisible();
  const map = page.getByRole("grid");
  await expect(map.getByRole("button", { name: /left|over the limit/ })).toHaveCount(0);
  await expect(map.getByRole("button", { name: /^Tue 5 Jan, 1 shift/ })).toBeVisible();
  // Nobody knows whether it is fixed, so nothing says that it is.
  await expect(page.getByText("is under the limit now")).toHaveCount(0);
});

for (const network of ["offline", "failing"] as const)
  test(`a check without an answer is no Yes (${network})`, async ({ page, api }) => {
    await openHome(page);
    const sheet = await openCheck(page);
    api.setNetwork(network);
    await pickDay({ page, api, sheet }, /^Sun 3 Jan/);
    await expect(sheet.getByText("Not checked", { exact: true })).toBeVisible();
    await expect(sentence(sheet, "Nokori could not check this shift")).toBeVisible();
    await expect(sheet.getByText(YES)).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Add this shift" })).toHaveCount(0);
    api.setNetwork("fine");
    await sheet.getByRole("button", { name: "Try again" }).click();
    await expect(sheet.getByText("シフトに入れません")).toBeVisible();
  });

test("a demo that has ended leads to the way in, with the reason and without old hours", async ({
  page,
  api,
}) => {
  await openHome(page);
  api.endSession();
  await page.getByRole("button", { name: "Shifts", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.getByText("Your demo has ended. You can start a new one.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(answerOf(page)).toHaveText("No time left today");
});
