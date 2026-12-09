import { expect, test } from "@playwright/test";

/** Round 4 item 1: no "{name}" text on screen one or anywhere in main, at 390 px. */
const PLACEHOLDER = /\{[A-Za-z_][A-Za-z0-9_]*(:[^}]*)?\}/;
const PAGES = ["/gold", "/qrl", "/Anthropic", "/btc", "/F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w", "/wallet/AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL"];

for (const path of PAGES)
  test(`no template placeholder in main on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await page.getByRole("main").innerText()).not.toMatch(PLACEHOLDER);
    expect(await page.title()).not.toMatch(PLACEHOLDER);
  });

// Gold is not in the replay recording: run against live data with E2E_LIVE=1.
test("live /gold: the headline has real numbers and no Real badge", async ({ page }) => {
  test.skip(!process.env.E2E_LIVE, "needs live data (E2E_LIVE=1)");
  await page.goto("/gold?mode=live");
  const h1 = page.locator("h1").first();
  await expect(h1).toContainText(/Gold itself is not on Solana\. CoinGecko maps \d+ tokens? backed by gold/, { timeout: 30_000 });
  expect(await page.locator("main").innerText()).not.toContain("{");
  await expect(h1.locator("[data-verdict]")).toHaveCount(0);
});
