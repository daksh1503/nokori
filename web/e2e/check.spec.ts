import { expect, test } from "./fake-api";
import { openCheck, openHome, pickDay, sentence, typeTimes } from "./steps";

// Journey 5: "Can I take this shift?"

test("no answer before a question; then a No with its reason, a better day, and Yes", async ({
  page,
  api,
}) => {
  await openHome(page);
  const sheet = await openCheck(page);
  await expect(sheet.getByText("Which shift?")).toBeVisible();
  await expect(sheet.getByText("Yes", { exact: true })).toHaveCount(0);

  await sheet.getByRole("button", { name: "Check these times" }).click();
  await expect(
    sheet.getByText("With this shift, 25–31 Dec would be 32h. The limit is 28h."),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "Try Tue 12 Jan, same times" }).click();
  await expect(sheet.getByRole("button", { name: "Add this shift" })).toBeVisible();
  await expect(sheet.getByText("シフトに入れます")).toBeVisible();

  // Nothing is saved by asking.
  expect(api.changes("POST")).toEqual([]);
  await sheet.getByRole("button", { name: "Add this shift" }).click();

  // Only what is missing is asked, under the same answer; the times are known.
  await expect(sheet.getByText("Which job?")).toBeVisible();
  await expect(sheet.getByText("シフトに入れます")).toBeVisible();
  await expect(sheet.getByText("Tue 12 Jan, 17:00–22:00")).toBeVisible();
  await expect(sheet.getByRole("textbox", { name: "Start" })).toHaveCount(0);
  expect(api.changes("POST")).toEqual([]);
  await sheet.getByRole("button", { name: "Add this shift" }).click();
  await expect(page.getByText("Added: Tue 12 Jan, 17:00–22:00")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const added = api.changes("POST");
  expect(added).toHaveLength(1);
  expect(added[0]?.body).toMatchObject({ date: "2027-01-12", start: "17:00", end: "22:00" });
});

test("a legal shift that uses the buffer is Risky, and a shorter one is a Yes", async ({
  page,
  api,
}) => {
  await openHome(page);
  const sheet = await openCheck(page);
  await pickDay({ page, api, sheet }, /^Wed 13 Jan/, 2);
  await typeTimes({ page, api, sheet }, "09:00", "18:00");
  await expect(sheet.getByText("要注意")).toBeVisible();
  await expect(sentence(sheet, "would be 27h of 28h.")).toBeVisible();
  await expect(sentence(sheet, "A late finish could break the limit.")).toBeVisible();
  await sheet.getByRole("button", { name: "Make it 09:00–17:30" }).click();
  // Exactly the recommended maximum keeps the whole buffer.
  await expect(sheet.getByText("シフトに入れます")).toBeVisible();
  await expect(sheet.getByRole("textbox", { name: "End" })).toHaveValue("17:30");
});

test("one minute more than the recommended maximum is not a Yes", async ({ page, api }) => {
  await openHome(page);
  const sheet = await openCheck(page);
  await pickDay({ page, api, sheet }, /^Wed 13 Jan/, 2);
  await typeTimes({ page, api, sheet }, "09:00", "17:31");
  await expect(sheet.getByText("要注意")).toBeVisible();
  await expect(sheet.getByText("シフトに入れます")).toHaveCount(0);
});

test("a time that is over and a time that is not finished get no Yes", async ({ page, api }) => {
  await openHome(page);
  const sheet = await openCheck(page);
  await pickDay({ page, api, sheet }, /^Mon 28 Dec, Today/);
  await expect(sheet.getByText("Too late", { exact: true })).toBeVisible();
  await expect(sentence(sheet, "It is already 22:40 on Mon 28 Dec")).toBeVisible();
  await sheet.getByRole("textbox", { name: "Start" }).fill("9:7x");
  await expect(sheet.getByText("What times?")).toBeVisible();
  await expect(sheet.getByText("シフトに入れます")).toHaveCount(0);
});

test("the old answer is gone while a new question is on its way", async ({ page, api }) => {
  await openHome(page);
  const sheet = await openCheck(page);
  await pickDay({ page, api, sheet }, /^Tue 12 Jan/, 2);
  await expect(sheet.getByText("シフトに入れます")).toBeVisible();
  api.setNetwork("silent");
  await sheet.getByRole("textbox", { name: /^End/ }).fill("23:00");
  await expect(sheet.getByText("シフトに入れます")).toHaveCount(0);
  await expect(sheet.getByText("Still checking, the connection is slow.")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Add this shift" })).toHaveCount(0);
});

test("the whole question can be asked with the keyboard", async ({ page, api }) => {
  await openHome(page);
  await page.keyboard.press("c");
  const sheet = page.getByRole("dialog", { name: "Can I take this shift?" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("radio", { name: "Tue 29 Dec" }).focus();
  for (const day of [/^Wed 30 Dec/, /^Thu 31 Dec/, /^Fri 1 Jan/]) {
    await page.keyboard.press("ArrowRight");
    await expect(sheet.getByRole("radio", { name: day })).toBeChecked();
    await api.heard(page);
  }
  await sheet.getByRole("textbox", { name: "Start" }).focus();
  await page.keyboard.press("ArrowUp");
  await expect(sheet.getByRole("textbox", { name: "Start" })).toHaveValue("17:30");
  await expect(sheet.getByText("シフトに入れません")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});
