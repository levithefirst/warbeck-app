import { expect, test } from "@playwright/test";

/** Round 3 features at 390 px, replay mode. */
const noOverflow = async (page: import("@playwright/test").Page) => {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(390);
};

test("R3-S3: Warn a friend links carry the encoded message", async ({ page }) => {
  await page.goto("/QRL");
  await page.locator("[data-warn] summary").click();
  const wa = await page.locator('[data-warn-link="whatsapp"]').getAttribute("href");
  expect(decodeURIComponent(wa!.split("text=")[1])).toMatch(/^That QRL is a copy\. .*Receipts: http/);
  const tg = await page.locator('[data-warn-link="telegram"]').getAttribute("href");
  expect(tg).toContain("https://t.me/share/url?url=");
  const x = await page.locator('[data-warn-link="x"]').getAttribute("href");
  expect(x).toContain("https://x.com/intent/tweet?text=");
});

test("R3-S2: the address lineup fits 390 px", async ({ page }) => {
  await page.goto("/FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx");
  await expect(page.locator("[data-lineup]")).toBeVisible();
  await expect(page.locator("[data-lineup-none]")).toHaveText("There is no real Quantum Resistant Ledger address on Solana.");
  await noOverflow(page);
});

test("R3-M4: a recorded QRL-copy buy reads as a copy", async ({ page }) => {
  await page.goto("/tx/48KpNF3fVnJiuBnyYXyEGkct8vJKUCWGzyftUxwz6hypKJx4YmzDyCu4Frt1BMdRGCkoj7sXSfbvVJWAKQ1uZFPS");
  await expect(page.locator("[data-tx-line]")).toContainText("This swap bought");
  await expect(page.locator("h1")).toHaveCount(1);
  await noOverflow(page);
});

test("R3-M3: the recorded wallet holds 1 copy and 1 real", async ({ page }) => {
  await page.goto("/wallet/AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL");
  await expect(page.locator("h1")).toHaveText("You hold 1 copy of famous assets.");
  await expect(page.locator('[data-wallet-list="real"] [data-holding]')).toHaveCount(1);
  await noOverflow(page);
});

test("R3-S7: Show the other N loads the rest of the list", async ({ page }) => {
  await page.goto("/QRL");
  const more = page.locator('[data-group="more-copies"]');
  if ((await more.count()) === 0) test.skip(true, "this recording has 20 or fewer copies");
  await more.locator("summary").click({ position: { x: 5, y: 5 } });
  await expect(more.locator("[data-lazy-copies] [data-token]").first()).toBeVisible();
});
