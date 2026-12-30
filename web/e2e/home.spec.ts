import type { Locator } from "@playwright/test";

import { expect, test } from "./fake-api";
import {
  answerOf,
  expectNoSidewaysScroll,
  newsOf,
  openBoard,
  openCalendar,
  openHome,
} from "./steps";

// Journey 3: how much today, what is wrong, and what to do about it.

test("today's answer and the week over the limit are read without scrolling", async ({ page }) => {
  await openHome(page);
  await expect(answerOf(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("Work again from Mon 11 Jan: up to 3h 30m.")).toBeInViewport({
    ratio: 1,
  });
  await expect(newsOf(page).getByText("1h over the limit")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("link", { name: "Fix 4–10 Jan" })).toBeInViewport({ ratio: 1 });
});

test("the lunch box names the limit and the dates of its hours", async ({ page }) => {
  await openHome(page);
  const box = page.getByRole("button", { name: /What do the rice balls mean/ });
  await expect(box).toContainText("27h of 28h used, 25–31 Dec.");
  await expect(box).toContainText("The last 1h is inside your safety buffer.");
  await box.click();
  await expect(newsOf(page).getByText("One rice ball is 1 hour")).toBeVisible();
  await expect(newsOf(page).getByText("The law allows 1h more today. Risky:")).toBeVisible();
  // The problem is still there while the student reads about the picture.
  await expect(newsOf(page).getByText("1h over the limit")).toBeVisible();
});

test("Fix leads to the same days in the calendar, also with the keyboard", async ({ page }) => {
  await openHome(page);
  await page.getByRole("link", { name: "Fix 4–10 Jan" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/calendar\/\?fix=2027-01-04&to=2027-01-10$/);
  await expect(page.getByRole("heading", { name: "1h over the limit 4–10 Jan" })).toBeVisible();
});

test("the things in the street lead to every screen", async ({ page }) => {
  await openHome(page);
  const places = page.getByRole("navigation", { name: "Places in town" });
  await places.getByRole("link", { name: "Calendar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
  await page.goBack();
  await expect(answerOf(page)).toHaveText("No time left today");
  await places.getByRole("link", { name: "My room, settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My room" })).toBeVisible();
});

test("the signs in the street never lie on each other, also in letters of twice the size", async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await openHome(page);
  const signs = page.getByRole("navigation", { name: "Places in town" }).locator("[data-sign]");
  await expect(signs).toHaveCount(4);
  await expect
    .poll(async () => {
      const boxes = await signs.evaluateAll((all) =>
        all.map((sign) => sign.getBoundingClientRect().toJSON() as DOMRect),
      );
      return boxes.some((a, i) =>
        boxes
          .slice(i + 1)
          .some(
            (b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom,
          ),
      );
    })
    .toBe(false);
  await expectNoSidewaysScroll(page);
});

test.describe("with nothing over a limit", () => {
  test.use({ account: "fine" });

  test("Home says so, and calls a booked shift booked, not time left", async ({ page }) => {
    await openHome(page, /^14h\s30m\sleft\stoday$/);
    const news = newsOf(page);
    await expect(news.getByText("Nothing is over the limit in the next 4 weeks.")).toBeVisible();
    await expect(news.getByText("Already booked:")).toBeVisible();
    await expect(
      news.getByText(/^Busiest\s7\sdays\sfrom\stoday\son:\s.*\sbooked\.$/),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /^Fix/ })).toHaveCount(0);
  });
});

test.describe("with several problems", () => {
  test.use({ account: "troubles" });

  test("Home and the board name every one with its hours, its dates and a way out", async ({
    page,
  }) => {
    await openHome(page, /left\stoday$/);
    const everyFix = ["Fix 3–9 Jan", "Fix 26 Jan–1 Feb", "Fix Sun 7 Feb", "Fix 19–25 Feb"];
    const news = newsOf(page);
    await expect(news.getByRole("link", { name: /^Fix/ })).toHaveCount(everyFix.length);
    const inOrder = async (place: Locator) => {
      for (const [k, name] of everyFix.entries())
        await expect(place.getByRole("link", { name: /^Fix/ }).nth(k)).toHaveAccessibleName(name);
    };
    await inOrder(news);
    for (const hours of ["8h over the limit", "1h over the 8h limit for a vacation day"])
      await expect(news.getByText(hours)).toBeVisible();
    const board = await openBoard(page);
    await inOrder(board);
    await expect(board.getByText("1h over the 8h limit for a vacation day")).toBeVisible();
  });
});

test.describe("when the shifts over the limit are all worked", () => {
  test.use({ account: "all-worked" });

  test("Home says from when to work again, and nowhere is there anything to fix", async ({
    page,
  }) => {
    await openHome(page, "2h over the limit");
    await expect(newsOf(page).getByText("These shifts are already worked.")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Fix/ })).toHaveCount(0);
    await openCalendar(page);
    await expect(page.getByRole("button", { name: /^Fix/ })).toHaveCount(0);
    await page.getByRole("radio", { name: "7 days" }).check({ force: true });
    await expect(page.getByText("30h of 28h used, 22–28 Dec.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Fix/ })).toHaveCount(0);
  });
});

test.describe("without a work permit", () => {
  test.use({ account: "no-permit" });

  test("no time is promised, and the week over the limit is still named", async ({ page }) => {
    await openHome(page, "No work permit yet");
    await expect(page.getByText("Any paid work needs a work permit first.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Fix 2–8 Jan" })).toBeVisible();
    await expect(page.getByText("left today")).toHaveCount(0);
  });
});
