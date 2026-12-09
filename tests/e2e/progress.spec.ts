import { expect, test } from "@playwright/test";

/**
 * S3: once the verdict is on screen, no progress block is left in the DOM and no "0 of N pages" line is
 * anywhere. Without JavaScript the streamed HTML may still hold the reading state, but never a stale count.
 */
test("a cold name: after the verdict, no progress block and no stale page count", async ({ page }) => {
  await page.goto(`/usdc?fresh=${Date.now()}`);
  await expect(page.locator("#count")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-progress]")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/from 0 of/);
});

test("no-JS fetch of /qrl: readable verdict or reading state, never 'from 0 of'", async ({ request }) => {
  const html = await (await request.get("/qrl")).text();
  expect(html).not.toMatch(/from 0 of/);
  expect(html).toMatch(/There's no real QRL on Solana|Finding the real one|Looking for copies/);
});
