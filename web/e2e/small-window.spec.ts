import { expect, test } from "./fake-api";
import {
  answerOf,
  expectNoSidewaysScroll,
  openBoard,
  openCalendar,
  openCheck,
  openHome,
} from "./steps";

// 320 px wide: the smallest phone, and a laptop at 400% zoom (WCAG 1.4.10).

test.use({ viewport: { width: 320, height: 568 } });

test("no screen scrolls sideways", async ({ page }) => {
  await openHome(page);
  await expectNoSidewaysScroll(page);
  await openCalendar(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole("radio", { name: "7 days" }).check({ force: true });
  await expect(page.getByRole("button", { name: "One day later" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.goto("/en/settings/");
  await expect(answerOf(page)).toHaveText("My room");
  await expectNoSidewaysScroll(page);
  await page.goto("/en/onboarding/");
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("no sheet scrolls sideways", async ({ page }) => {
  await openHome(page);
  const inside = (sheet: ReturnType<typeof page.getByRole>) =>
    sheet.evaluate((box) =>
      [box, ...box.querySelectorAll("*")]
        .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX))
        .map((e) => e.scrollWidth - e.clientWidth)
        .filter((tooWide) => tooWide > 0),
    );
  const check = await openCheck(page);
  expect(await inside(check)).toEqual([]);
  await page.keyboard.press("Escape");
  const board = await openBoard(page);
  expect(await inside(board)).toEqual([]);
  await board.getByRole("button", { name: "Add a shift" }).click();
  expect(await inside(page.getByRole("dialog", { name: "Add a shift" }))).toEqual([]);
  await expectNoSidewaysScroll(page);
});

test.describe("before signing in", () => {
  test.use({ signedIn: false });

  test("the landing page does not scroll sideways, and the demo can be started", async ({
    page,
  }) => {
    await page.goto("/en/");
    await expect(answerOf(page)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.getByRole("button", { name: "Try the demo" }).first().click();
    await expect(answerOf(page)).toHaveText("No time left today");
  });
});

test("every control on Home and in the calendar can be hit with a finger", async ({ page }) => {
  await openHome(page);
  const tooSmall = () =>
    page.locator("main :is(button, a[href]):visible").evaluateAll((all) =>
      all
        .map((e) => ({
          name: e.getAttribute("aria-label") ?? e.textContent,
          box: e.getBoundingClientRect(),
        }))
        .filter(({ box }) => box.width < 43.5 || box.height < 43.5)
        .map(({ name, box }) => `${name}: ${Math.round(box.width)}x${Math.round(box.height)}`),
    );
  expect(await tooSmall()).toEqual([]);
  await openCalendar(page);
  expect(await tooSmall()).toEqual([]);
});
