import { expect, type Page } from "@playwright/test";

import type { FakeApi } from "./fake-api";

/** Steps that many journeys take. Each ends when the screen has answered. */

export const answerOf = (page: Page) => page.getByRole("heading", { level: 1 });

export async function openHome(page: Page, answer: string | RegExp = "No time left today") {
  await page.goto("/en/home/");
  await expect(answerOf(page)).toHaveText(answer);
}

/** The text box on Home, with what is wrong and what comes next. */
export const newsOf = (page: Page) => page.getByRole("region", { name: "What to know" });

export async function openCalendar(page: Page, search = "") {
  await page.goto(`/en/calendar/${search}`);
  await expect(dayOf(page, /./).first()).toBeVisible();
}
export const mapOf = (page: Page) => page.getByRole("grid", { name: /^Town map/ });
export const dayOf = (page: Page, name: RegExp) => mapOf(page).getByRole("button", { name });

export async function openBoard(page: Page) {
  await page.getByRole("button", { name: "Shifts", exact: true }).click();
  const board = page.getByRole("dialog", { name: /^Shifts/ });
  await expect(board).toBeVisible();
  return board;
}

export async function openCheck(page: Page) {
  await page.getByRole("button", { name: "Can I take a shift?" }).click();
  const check = page.getByRole("dialog", { name: "Can I take this shift?" });
  await expect(check).toBeVisible();
  return check;
}

/** The sentence of an answer, not its twin for screen readers. */
export const sentence = (sheet: Sheet, words: string) =>
  sheet.getByRole("paragraph").filter({ hasText: words });

type Sheet = ReturnType<Page["getByRole"]>;

/** Types the times of a shift, as somebody would: one after the other. */
export async function typeTimes(
  { page, api, sheet }: { page: Page; api: FakeApi; sheet: Sheet },
  start: string,
  end: string,
) {
  await sheet.getByRole("textbox", { name: "Start" }).fill(start);
  await api.heard(page);
  await sheet.getByRole("textbox", { name: /^End/ }).fill(end);
  await api.heard(page);
}

/** Picks a day on the plates; turns the week until it is there. */
export async function pickDay(
  { page, api, sheet }: { page: Page; api: FakeApi; sheet: Sheet },
  day: RegExp,
  weeksOn = 0,
) {
  for (let i = 0; i < weeksOn; i++) {
    await sheet.getByRole("button", { name: "Week after" }).click();
    await api.heard(page);
  }
  await sheet.getByRole("radio", { name: day }).check({ force: true });
  await api.heard(page);
}

export async function expectNoSidewaysScroll(page: Page) {
  const tooWide = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });
  expect(tooWide, "pixels wider than the window").toBeLessThanOrEqual(0);
}
