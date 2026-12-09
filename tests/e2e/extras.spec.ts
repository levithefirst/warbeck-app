import { expect, test } from "@playwright/test";

const noSideScroll = async (page: import("@playwright/test").Page) => {
  const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(w.sw).toBeLessThanOrEqual(w.cw);
};

test("/new states how far back it read, shows verdict rows with links, and fits 390px", async ({ page }) => {
  const res = await page.goto("/new");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Copies born today");
  await expect(page.locator("[data-new-reach]")).toContainText("newest");
  await noSideScroll(page);
  const rows = page.locator("[data-new-copy]");
  const n = await rows.count();
  if (n) {
    await expect(rows.first().locator("[data-new-open]")).toHaveAttribute("href", /^\/[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    await expect(rows.first().locator('a[href^="https://www.geckoterminal.com/solana/pools/"]')).toBeVisible();
  } else {
    await expect(page.locator("[data-new-none]")).toBeVisible();
  }
});

test("the replay wallet shows the clean-up summary and a recorded sell quote", async ({ page }) => {
  await page.goto("/wallet/AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL");
  await expect(page.locator("[data-cleanup-summary]")).toContainText("They claim");
  await expect(page.locator('[data-cleanup-sell="quoted"]').first()).toBeVisible();
  await noSideScroll(page);
});

test("the telegram webhook refuses a request without the secret", async ({ request }) => {
  const res = await request.post("/api/telegram", { data: { message: { text: "/start", chat: { id: 1 } } } });
  expect(res.status()).toBe(403);
});
