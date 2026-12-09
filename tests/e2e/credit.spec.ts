import { expect, test } from "@playwright/test";

test("R1: linked CoinGecko credit within one swipe of the /qrl first screen, and it opens", async ({ page, request }) => {
  await page.goto("/qrl");
  const near = page.locator("[data-credit-near] a[data-credit=coingecko]");
  await expect(near).toBeVisible();
  const box = await near.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeLessThan(844 * 2);
  const href = await near.getAttribute("href");
  expect(href).toMatch(/^https:\/\/www\.coingecko\.com\//);
  const res = await request.get(href!, { failOnStatusCode: false, timeout: 20_000 }).catch(() => null);
  // Network may be blocked; when it answers it must be a 2xx/3xx, or Cloudflare's bot challenge
  // (coingecko.com answers scripted clients with 403 + cf-mitigated: challenge; a browser gets the page).
  if (res) {
    const challenged = res.status() === 403 && res.headers()["cf-mitigated"] === "challenge";
    expect(challenged || res.status() < 400).toBe(true);
  }
  await expect(page.locator("footer a[data-credit=coingecko]")).toHaveCount(1);
});
