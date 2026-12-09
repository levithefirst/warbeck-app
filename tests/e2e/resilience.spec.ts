import { expect, test, type Page } from "@playwright/test";

/** R11: offline mid-search, the loading screen keeps header and search, Copy link is never covered. */

async function search(page: Page, q: string) {
  // the box submits through the client router once hydrated; before that it is a plain form (same wait as demo.spec)
  await page.locator("form[role=search][data-ready]").first().waitFor();
  await page.getByLabel("Coin, stock, mint or link").fill(q);
  await page.getByRole("button", { name: "Check" }).click();
}

test("offline: search keeps the last verdict with a banner, and works again once online", async ({ page, context }) => {
  await page.goto("/qrl");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText("There's no real QRL on Solana");

  await context.setOffline(true);
  await search(page, "BONK");
  await expect(page.locator("[data-offline]")).toHaveText("You're offline. Your last result is still here.");
  expect(page.url()).not.toContain("chrome-error");
  await expect(h1).toHaveText("There's no real QRL on Solana");

  // back online: the held search runs
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/BONK$/);
  await expect(page.locator("[data-offline]")).toHaveCount(0);
  await expect(page.locator("#verdict")).toBeVisible();

  // and a fresh search works
  await search(page, "Anthropic");
  await expect(page).toHaveURL(/\/Anthropic$/);
  await expect(h1).toContainText("Anthropic");
});

test("slow network: logo and search box stay on screen while the verdict is pending", async ({ page }) => {
  await page.goto("/qrl");
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(/\/Anthropic/, async (route) => {
    await gate;
    await route.continue();
  });
  await search(page, "Anthropic");
  await page.waitForTimeout(800);
  await expect(page.getByLabel("Coin, stock, mint or link")).toBeVisible();
  await expect(page.getByLabel("Coin, stock, mint or link")).toHaveValue("Anthropic");
  await expect(page.getByRole("link", { name: /warbeck/i }).first()).toBeVisible();
  release();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Anthropic");
});

test("390px, dark, replay: Copy link is fully visible on first view and not under the search bar", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto("/qrl?mode=replay");
  expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
  const btn = page.getByRole("button", { name: "Copy link" });
  await expect(btn).toBeVisible();
  const b = (await btn.boundingBox())!;
  const bar = (await page.locator("form[role=search]").boundingBox())!;
  expect(b.y).toBeGreaterThanOrEqual(0);
  // the bar sits in the page flow above the verdict (final brief items 7 and 17): never fixed over content
  expect(await page.locator("form[role=search]").evaluate((f) => getComputedStyle(f).position)).not.toBe("fixed");
  expect(b.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  // the element at the button's centre is the button, not the bar
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.textContent ?? "", [b.x + b.width / 2, b.y + b.height / 2]);
  expect(hit).toContain("Copy link");
  await ctx.close();
});
