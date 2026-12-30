import { expect, test } from "./fake-api";

test.use({ signedIn: false });

// The static server sends vercel.json's headers, so these tests run the app
// under the production Content-Security-Policy.

test("pages are served with the security headers", async ({ page }) => {
  const res = await page.goto("/en/");
  const headers = res?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
});

test("the app runs under the CSP without violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text())) {
      violations.push(msg.text());
    }
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // React hydrated, so the inline Next.js scripts were allowed to run.
  await expect
    .poll(() => page.evaluate(() => Boolean((window as { next?: unknown }).next)))
    .toBe(true);
  expect(violations).toEqual([]);
});

test("malformed and traversal paths get a 404, not a crash or a file", async ({ request }) => {
  for (const path of ["/%E0%A4%A", "/..%2f..%2fpackage.json", "/../vercel.json"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
  }
  expect((await request.get("/en/")).status()).toBe(200);
});

test("the signed-in app runs under the CSP without violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text())) {
      violations.push(msg.text());
    }
  });
  await page.goto("/en/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page).toHaveURL(/\/en\/home\/$/);
  for (const path of ["/en/home/", "/en/calendar/", "/en/settings/", "/en/onboarding/"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  expect(violations).toEqual([]);
});
