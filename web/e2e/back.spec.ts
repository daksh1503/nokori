import { expect, test } from "./fake-api";
import { answerOf, openBoard, openCheck, openHome } from "./steps";

// The browser's Back closes what lies on top, and only that.

test("Back closes the check and leaves the student on Home", async ({ page }) => {
  await openHome(page);
  const check = await openCheck(page);
  await page.goBack();
  await expect(check).toBeHidden();
  await expect(page).toHaveURL(/\/en\/home\/$/);
  await expect(page.getByRole("button", { name: "Can I take a shift?" })).toBeFocused();
});

test("Back goes from a shift to the board, and from the board to the street", async ({ page }) => {
  await openHome(page);
  const board = await openBoard(page);
  await board.getByRole("button", { name: /^Tue 5 Jan/ }).click();
  await expect(page.getByRole("dialog", { name: "Change a shift" })).toBeVisible();
  await page.goBack();
  await expect(board).toBeVisible();
  await expect(board.getByRole("button", { name: /^Tue 5 Jan/ })).toBeFocused();
  await page.goBack();
  await expect(board).toBeHidden();
  await expect(answerOf(page)).toHaveText("No time left today");
});

test("Back asks before typed words are lost", async ({ page }) => {
  await openHome(page);
  await (await openBoard(page)).getByRole("button", { name: "Add a shift" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a shift" });
  await sheet.getByRole("button", { name: "Add a note" }).click();
  await sheet.getByRole("textbox", { name: "Note" }).fill("Bring the key");
  await page.goBack();
  await expect(sheet.getByText("Close without saving?")).toBeVisible();
  await sheet.getByRole("button", { name: "Keep writing" }).click();
  await expect(sheet.getByRole("textbox", { name: "Note" })).toHaveValue("Bring the key");
});

test("a sheet closed with Escape leaves no step behind in the history", async ({ page }) => {
  await page.goto("/en/settings/");
  await page.getByRole("link", { name: "Back" }).click();
  await expect(answerOf(page)).toHaveText("No time left today");
  const check = await openCheck(page);
  await page.keyboard.press("Escape");
  await expect(check).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/settings\/$/);
});
