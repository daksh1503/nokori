import { expect, test, type Page } from "@playwright/test";

import { fakeApi, today } from "./fake-api";

async function startDemo(page: Page) {
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page).toHaveURL(/\/en\/home\/$/);
  await expect(page.getByRole("heading", { name: "Your 4 weeks" })).toBeVisible();
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
}

test.describe("signed in with the demo", () => {
  test("dashboard answers whether the next 4 weeks are OK", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "All 4 weeks are under the limit." }),
    ).toBeVisible();
    // The LED digits show how much room there is today (23h 30m used of 28h),
    // naming the limit and the dates it comes from.
    await expect(
      page.getByText(
        /^You can still work today: 4h 30m\. 28h limit for any 7 days\. Tightest 7 days: /,
      ),
    ).toBeAttached();
    // Four weeks, each showing its tightest 7 days.
    const line = page
      .getByRole("list")
      .filter({ has: page.getByRole("link", { name: /to spare/ }) });
    await expect(line.getByRole("link")).toHaveCount(4);
    await expect(line.getByRole("link").first()).toHaveAccessibleName(
      /23h 30m of 28h\. 4h 30m to spare/,
    );
    // A 24-hour track for each of the next 7 days.
    const days = page.getByRole("region", { name: "Next 7 days" });
    await expect(days.getByRole("list").getByRole("link")).toHaveCount(7);
    await expect(page.getByText("Demo mode: resets when you refresh.")).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("the 7-day window reads out any 7 days, by keyboard or by dragging", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    const lens = page.getByRole("slider", { name: "7-day window" });
    await lens.focus();
    await page.keyboard.press("Home");
    await expect(lens).toHaveAttribute("aria-valuenow", "0");
    await expect(lens).toHaveAttribute("aria-valuetext", /23h 30m of 28h, 4h 30m to spare$/);
    await page.keyboard.press("ArrowRight");
    await expect(lens).toHaveAttribute("aria-valuenow", "1");

    await lens.scrollIntoViewIfNeeded();
    const box = (await lens.boundingBox())!;
    const y = box.y + box.height / 3;
    await page.mouse.move(box.x + box.width * 0.3, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 40, y, { steps: 8 });
    await page.mouse.up();
    await expect(lens).toHaveAttribute("aria-valuenow", "27");
  });

  test("moving through time never changes the calendar's height", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.goto("/en/calendar/");
    await expect(page.getByRole("button", { name: /5h (planned|worked)/ }).first()).toBeVisible();
    // A slow connection: the frame must hold while the next month loads.
    await page.route("**/api/**", async (route) => {
      await new Promise((done) => setTimeout(done, 200));
      await route.fallback();
    });
    await page.evaluate(() => {
      const seen = new Set<number>();
      (window as unknown as { heights: Set<number> }).heights = seen;
      const look = () => {
        seen.add(document.documentElement.scrollHeight);
        requestAnimationFrame(look);
      };
      look();
    });
    for (const name of [/^Next/, /^Next/, /^Previous/]) {
      await page.getByRole("button", { name }).click();
      await page.waitForTimeout(450);
    }
    await page.getByText("Week", { exact: true }).click();
    await page.waitForTimeout(450);
    const heights = await page.evaluate(() => [
      ...(window as unknown as { heights: Set<number> }).heights,
    ]);
    expect(heights).toHaveLength(1);
  });

  test("adding a shift warns about overlaps and saves a free slot", async ({ page }) => {
    const api = await fakeApi(page);
    await startDemo(page);
    await page.getByRole("button", { name: "Add shift" }).first().click();
    const sheet = page.getByRole("dialog", { name: "Add shift" });
    await expect(sheet).toBeVisible();

    // The demo already has 17:00–22:00 today, so the sheet offers the next free day.
    await expect(sheet.getByLabel("Date")).not.toHaveValue(today());
    await sheet.getByLabel("Date").fill(today());
    await sheet.getByLabel("Start").fill("18:00");
    await sheet.getByLabel("End").fill("21:00");
    await expect(sheet.getByTestId("reading")).toContainText("You already work then");
    await expect(sheet.getByRole("button", { name: "Save shift" })).toBeDisabled();

    await sheet.getByLabel("Start").fill("09:00");
    await sheet.getByLabel("End").fill("11:00");
    await expect(sheet.getByTestId("reading")).toContainText("Safe to take");
    await sheet.getByRole("button", { name: "Save shift" }).click();
    await expect(page.getByText("Shift saved.")).toBeVisible();
    expect(api.requests.some((r) => r.method === "POST" && r.path === "/api/shifts")).toBe(true);
  });

  test("Can I take this shift? gives a verdict and the max safe length", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.getByRole("button", { name: "Can I take this shift?" }).first().click();
    const sheet = page.getByRole("dialog", { name: "Can I take this shift?" });
    await sheet.getByLabel("Date").fill(today());
    await sheet.getByLabel("Start").fill("06:00");
    await sheet.getByLabel("End").fill("10:00");
    await expect(sheet.getByTestId("reading")).toContainText("Legal, but tight");
    // Screen readers get the whole answer as one sentence.
    await expect(sheet.getByRole("status")).toContainText(
      /^Legal, but tight\..*Max safe length on this day: 3h\.$/,
    );
    await sheet.getByRole("button", { name: "Use the max safe length" }).click();
    await expect(sheet.getByLabel("End")).toHaveValue("09:00");
    await expect(sheet.getByTestId("reading")).toContainText("Safe to take");
  });

  test("calendar shows the month and opens a day's shift", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.goto("/en/calendar/");
    await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
    await expect(page.getByRole("button", { name: /5h (planned|worked)/ }).first()).toBeVisible();
    // Weeks under the limit carry a teal line too, so a fixed week doesn't go blank.
    await expect(page.getByText("Week with room to spare")).toBeVisible();
    await noHorizontalScroll(page);
    await page.getByText("Week", { exact: true }).click();
    await page
      .getByRole("button", { name: /^Konbini/ })
      .first()
      .click();
    await expect(page.getByRole("dialog", { name: "Edit shift" })).toBeVisible();
  });

  test("editing a shift saves the new times", async ({ page }) => {
    const api = await fakeApi(page);
    await startDemo(page);
    await page.goto("/en/calendar/?view=week");
    await page.getByRole("button", { name: /Konbini.*17:00–22:00/ }).click();
    const sheet = page.getByRole("dialog", { name: "Edit shift" });
    await expect(sheet.getByLabel("Start")).toHaveValue("17:00");

    await sheet.getByLabel("Start").fill("18:00");
    await sheet.getByLabel("End").fill("20:30");
    // The shift is checked without counting its old hours, so it doesn't overlap itself.
    await expect(sheet.getByTestId("reading")).toContainText("Safe to take");
    await sheet.getByRole("button", { name: "Save shift" }).click();

    await expect(page.getByText("Shift saved.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Konbini.*18:00–20:30/ })).toBeVisible();
    const patch = api.requests.find((r) => r.method === "PATCH");
    expect(patch?.path).toBe("/api/shifts/s1");
    expect(patch?.body).toMatchObject({ start: "18:00", end: "20:30" });
    expect(api.requests.find((r) => r.path === "/api/check-shift" && r.body)?.body).toMatchObject({
      excludeShiftId: "s1",
    });
  });

  test("fixing a week confirms it is safe and drops the fixing outline", async ({ page }) => {
    // 5h today on top of 23h 30m elsewhere: 30 minutes over.
    await fakeApi(page, { elsewhere: 1410 });
    await startDemo(page);
    await page.goto(`/en/calendar/?date=${today()}&fix=${today()}&view=week`);
    const banner = page.getByRole("status").filter({ hasText: /of 28h/ });
    await expect(banner).toContainText("is 30m over");
    await expect(page.getByText("Week you're fixing")).toBeVisible();

    await page.getByRole("button", { name: /^Konbini/ }).click();
    const sheet = page.getByRole("dialog", { name: "Edit shift" });
    await sheet.getByLabel("End").fill("18:00");
    await sheet.getByRole("button", { name: "Save shift" }).click();
    await expect(banner).toContainText(/Fixed: .* is safe\./);
    await expect(page.getByText("Week you're fixing")).toHaveCount(0);
  });

  test("fixing lists what removing each shift does, asks first and can be undone", async ({
    page,
  }) => {
    const api = await fakeApi(page, { elsewhere: 1410 });
    await startDemo(page);
    // Home names the exact days that are over and leads to them.
    await page.getByRole("link", { name: /^Fix / }).click();
    const list = page.getByRole("region", { name: "Shifts you could remove" });
    await expect(list.getByText("Back under the limit without it.")).toBeVisible();
    await noHorizontalScroll(page);
    const deletes = () => api.requests.filter((r) => r.method === "DELETE").length;

    await list.getByRole("button", { name: /^Remove Konbini/ }).click();
    const ask = list.getByRole("group", { name: /^Remove Konbini.*\?$/ });
    await expect(ask).toBeVisible();
    expect(deletes()).toBe(0);
    await ask.getByRole("button", { name: "Keep" }).click();
    await expect(list.getByRole("button", { name: /^Remove Konbini/ })).toBeFocused();
    expect(deletes()).toBe(0);

    await list.getByRole("button", { name: /^Remove Konbini/ }).click();
    await ask.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText(/Fixed: .* is safe\./)).toBeVisible();
    expect(deletes()).toBe(1);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(list.getByRole("button", { name: /^Remove Konbini/ })).toBeVisible();
    await expect(page.getByText(/is 30m over\./).first()).toBeVisible();
  });

  test("the calendar shows the hours left on coming days and where it goes over", async ({
    page,
  }) => {
    await fakeApi(page, { elsewhere: 1410 });
    await startDemo(page);
    await page.goto("/en/calendar/");
    await expect(page.getByText(/^Hours left are for adding work on that day only/)).toBeVisible();
    await expect(page.getByRole("button", { name: /30m over/ }).first()).toBeVisible();
    const over = page.getByRole("region", { name: "Over the limit" });
    await expect(over).toContainText("is 30m over: 28h 30m of 28h.");
    await over.getByRole("link", { name: /^Fix / }).click();
    await expect(page.getByRole("heading", { name: "Shifts you could remove" })).toBeInViewport();
    await expect(over).toHaveCount(0); // now in the banner
    await noHorizontalScroll(page);
  });

  test("a no offers the next day the same times are safe", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.getByRole("button", { name: "Can I take this shift?" }).first().click();
    const sheet = page.getByRole("dialog", { name: "Can I take this shift?" });
    await sheet.getByLabel("Date").fill(today());
    await sheet.getByLabel("Start").fill("18:00");
    await sheet.getByLabel("End").fill("21:00");
    await expect(sheet.getByTestId("reading")).toContainText("You already work then");
    await sheet.getByRole("button", { name: /^Same times on / }).click();
    await expect(sheet.getByLabel("Date")).not.toHaveValue(today());
    await expect(sheet.getByLabel("Start")).toHaveValue("18:00");
    await expect(sheet.getByTestId("reading")).toContainText("Closest limit: 26h 30m of 28h");
  });

  test("a week that was never over is called clear, not fixed", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.goto(`/en/calendar/?date=${today()}&fix=${today()}`);
    const banner = page.getByRole("status").filter({ hasText: /of 28h/ });
    await expect(banner).toContainText("is clear.");
    await expect(banner).not.toContainText("Fixed");
  });

  test("days are never called free when their shifts could not be loaded", async ({ page }) => {
    await fakeApi(page);
    await page.route(/\/api\/shifts/, (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "internal", message: "Something went wrong." } }),
      }),
    );
    await startDemo(page);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page.getByText("Free", { exact: true })).toHaveCount(0);
  });

  test("Home has its final shape before the figures arrive", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.route(/\/api\/(status|jobs|shifts)/, async (route) => {
      await new Promise((done) =>
        setTimeout(done, route.request().url().includes("shifts") ? 900 : 500),
      );
      await route.fallback();
    });
    await page.addInitScript(() => {
      const seen = new Set<number>();
      (window as unknown as { tops: Set<number> }).tops = seen;
      const look = () => {
        const el = document.querySelector("#four-weeks");
        if (el) seen.add(Math.round(el.getBoundingClientRect().top + scrollY));
        requestAnimationFrame(look);
      };
      look();
    });
    await page.reload();
    await expect(
      page.getByText("Next shift: Konbini").or(page.getByText("No shift coming up.")),
    ).toBeVisible();
    const tops = await page.evaluate(() => [...(window as unknown as { tops: Set<number> }).tops]);
    expect(tops).toHaveLength(1);
  });

  test("each page has its own title, and focus follows a link inside a page", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await expect(page).toHaveTitle("Home · Nokori");
    const day = page.getByRole("region", { name: "Next 7 days" }).getByRole("link").nth(1);
    await day.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveTitle("Calendar · Nokori");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });

  test("a new page fades in whole, without its title going missing", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    // Everything the browser moves or fades while the page changes.
    await page.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      const seen: string[] = [];
      Object.assign(window, { seen });
      document.startViewTransition = (update) => {
        const change = start(update);
        void change.ready.then(() => {
          for (const a of document.getAnimations()) {
            const part = (a.effect as KeyframeEffect | null)?.pseudoElement ?? "";
            if (part.startsWith("::view-transition-")) {
              seen.push(`${part} ${(a as CSSAnimation).animationName}`);
            }
          }
        });
        return change;
      };
    });
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Calendar" })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: /Calendar/ })).toBeVisible();
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    await expect.poll(seen).toContain("::view-transition-old(words-sky-home) fade-out");
    expect(await seen()).toContain("::view-transition-new(words-sky-calendar) fade-in");
    expect(await seen()).toContain("::view-transition-new(words-body-calendar) fade-in");
    // Only the horizon travels, with nothing written on it.
    const travelling = (await seen()).filter((x) => x.includes("group-anim"));
    expect(travelling).toEqual([
      "::view-transition-group(sheet) -ua-view-transition-group-anim-sheet",
    ]);
  });

  test("a page opens on the press, and letting go elsewhere goes back", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a finger opens pages on release");
    await fakeApi(page);
    await startDemo(page);
    const rail = page.getByRole("navigation", { name: "Main" });
    const link = (name: string) => rail.getByRole("link", { name });
    const press = async (name: string) => {
      const box = (await link(name).boundingBox())!;
      await page.mouse.move(box.x + 20, box.y + 20);
      await page.mouse.down();
    };

    await press("Calendar");
    await expect(page).toHaveURL(/\/calendar\/$/);
    await page.mouse.move(700, 400);
    await page.mouse.up();
    await expect(page).toHaveURL(/\/home\/$/);
    await expect(link("Home")).toHaveAttribute("aria-current", "page");

    // A whole click opens it once: a single step back leads home.
    await press("Settings");
    await page.mouse.up();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/home\/$/);

    // Quick clicks end on the last page that was asked for.
    for (const name of ["Calendar", "Settings", "Home", "Calendar"]) await link(name).click();
    await expect(page.getByRole("heading", { level: 1, name: /Calendar/ })).toBeVisible();
    await expect(page).toHaveURL(/\/calendar\/$/);
    await expect(link("Calendar")).toHaveAttribute("aria-current", "page");

    // The keyboard opens pages as ever.
    await link("Home").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/home\/$/);
  });

  test("a name typed in Settings is saved when the menu is used right after", async ({ page }) => {
    // The demo's own engine: the fake API doesn't keep names.
    await startDemo(page);
    const rail = page.getByRole("navigation", { name: "Main" });
    await rail.getByRole("link", { name: "Settings" }).click();
    await page.getByLabel("Display name").fill("Aiko");
    await rail.getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(/\/home\/$/);
    await rail.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByLabel("Display name")).toHaveValue("Aiko");
  });

  test("settings lists jobs and the time zone", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.goto("/en/settings/");
    await expect(page.getByText("Asia/Tokyo")).toBeVisible();
    await expect(page.getByRole("button", { name: /Konbini/ })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Safe/ })).toBeChecked();
    await expect(page.getByText("Recommended")).toBeVisible();
    await noHorizontalScroll(page);
    await expect(page.locator("main").getByRole("heading", { level: 2 })).toHaveText([
      "You",
      "Your limits",
      "Your jobs",
      "Your vacations",
      "Appearance",
      "Account",
    ]);
  });

  test("signing out returns to the landing page", async ({ page }) => {
    await fakeApi(page);
    await startDemo(page);
    await page.getByRole("button", { name: "Leave demo" }).click();
    await expect(page).toHaveURL(/\/en\/$/);
  });
});

test("signed-out visitors are sent from the app to the landing page", async ({ page }) => {
  await fakeApi(page);
  await page.goto("/en/home/");
  await expect(page).toHaveURL(/\/en\/$/);
});

test("N opens a new shift on desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcuts are for desktop");
  await fakeApi(page);
  await startDemo(page);
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog", { name: "Add shift" })).toBeVisible();
});
