import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./fake-api";
import { answerOf, openHome } from "./steps";

// Journey 1: from the landing page to today's answer.

test.describe("a visitor", () => {
  test.use({ signedIn: false });

  test("reads what Nokori is, the rule with its law, and the disclaimer", async ({ page }) => {
    await page.goto("/en/");
    await expect(page).toHaveTitle(messages.Metadata.title);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(answerOf(page)).toHaveText(messages.Landing.headline);
    await expect(page.getByText(messages.Landing.intro)).toBeVisible();
    await expect(page.getByText(messages.Common.disclaimer)).toBeVisible();
  });

  test("comes from the bare address to the English page", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/en\/$/);
    await expect(answerOf(page)).toBeVisible();
  });

  test("starts the demo with one tap and reads today's answer", async ({ page }) => {
    await page.goto("/en/");
    const demo = page.getByRole("button", { name: "Try the demo" }).first();
    await expect(demo).toBeInViewport({ ratio: 1 });
    await demo.click();
    await expect(page).toHaveURL(/\/en\/home\/$/);
    await expect(answerOf(page)).toHaveText("No time left today");
    await expect(page.getByText(/^Demo:\sends\sTue\s29\sDec,\s22:40$/)).toBeVisible();
  });

  test("starts the demo with the keyboard alone", async ({ page }) => {
    await page.goto("/en/");
    const demo = page.getByRole("button", { name: "Try the demo" }).first();
    await expect(demo).toBeEnabled();
    for (let i = 0; i < 6 && !(await demo.evaluate((e) => e === document.activeElement)); i++)
      await page.keyboard.press("Tab");
    await expect(demo).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(answerOf(page)).toHaveText("No time left today");
  });

  test("who opens a page of the app is asked to come in first", async ({ page }) => {
    await page.goto("/en/home/");
    await expect(page).toHaveURL(/\/en\/$/);
    await expect(page.getByText("Please sign in or try the demo first.")).toBeVisible();
  });
});

test("leaving the demo leads back to the landing page", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "End demo" }).click();
  await expect(page).toHaveURL(/\/en\/$/);
  await page.goto("/en/home/");
  await expect(page).toHaveURL(/\/en\/$/);
});

test("an address that does not exist says so and leads back", async ({ page }) => {
  await page.goto("/en/nothing/");
  await expect(page.getByRole("heading", { name: messages.NotFound.title })).toBeVisible();
  await expect(page.getByRole("link", { name: messages.NotFound.back })).toBeVisible();
});
