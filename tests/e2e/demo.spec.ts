import { expect, test, type Page } from "@playwright/test";

async function noSideScroll(page: Page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(w).toBeLessThanOrEqual(390);
}

async function search(page: Page, q: string) {
  const box = page.getByRole("searchbox").or(page.getByLabel("Coin, stock, mint or link"));
  await box.fill(q);
  await page.getByRole("button", { name: "Check" }).click();
}

test("replay demo path at 390px: QRL, Anthropic, paste a copy, paste Backpack ANT, open /qrl", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  // 1. First screen opens on the negative verdict, with the copy count from the data in use.
  await page.goto("/");
  await expect(page.locator("#verdict-title")).toHaveText("There's no real QRL on Solana");
  await expect(page.locator('[data-banner]')).toContainText("Replay of data captured 5 Dec 2026, 14:43 WAT. Prices have moved.");
  const n = await page.locator("#count").getAttribute("data-count");
  expect(Number(n)).toBeGreaterThan(0);
  await expect(page.locator("#count")).toContainText(`All ${n} tokens called QRL are copies (read 5 Dec 2026, 14:43 WAT)`);
  await expect(page.locator("#verdict [data-verdict=copy]")).toBeVisible();
  await expect(page.locator("[data-oldest]")).toContainText("8ehhvGzb");
  await expect(page.locator("[data-oldest]")).toContainText("7 Mar 2026");
  await expect(page.locator("[data-thin]").first()).toContainText(/traded in 24h, pool holds [0-9.]+ SOL/);
  await noSideScroll(page);

  // Receipts drawer: tapping a number opens it at its source.
  await page.locator("#verdict a[data-src]").first().click();
  await expect(page.locator("#receipts")).toHaveAttribute("open", "");
  await expect(page.locator("#receipts")).toContainText("api.geckoterminal.com/api/v2/search/pools");

  // 2. Anthropic: mapped issuers with prices and Jupiter flags, then copies.
  await search(page, "Anthropic");
  await expect(page).toHaveURL(/\/Anthropic$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Anthropic isn't public, so its shares can't be on Solana. 3 tokenized products claim exposure to its private shares");
  await expect(page.locator('[data-bucket=real]')).toHaveCount(3);
  await expect(page.locator('[data-bucket=real]').first()).toContainText("Jupiter: verified");
  await expect(page.locator('[data-bucket=copy]', { hasText: "Anthropic official" }).first()).toBeVisible();
  await noSideScroll(page);

  // 3. Paste a copy mint.
  await search(page, "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx");
  await expect(page.locator("#focus [data-verdict=copy]").first()).toBeVisible();
  await expect(page.locator("#focus")).toContainText("The real Quantum Resistant Ledger isn't on Solana, so anything using its name there is a copy.");

  // 4. Paste Backpack ANT: Not sure with the reason.
  await search(page, "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe");
  await expect(page.locator("#focus [data-verdict=unsure]").first()).toBeVisible();
  await expect(page.locator("#focus")).toContainText("Issued by Backpack Securities, which CoinGecko lists for");
  await expect(page.locator("#focus")).toContainText("Jupiter marks this mint verified.");

  // 5. Per-ticker link and share card.
  await page.goto("/qrl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("There's no real QRL on Solana");
  await page.locator("[data-share]").click();
  await expect(page.locator("[data-share]")).toContainText(/copied/i);
  const og = await page.request.get("/qrl/opengraph-image");
  expect(og.status()).toBe(200);
  expect(og.headers()["content-type"]).toContain("image/png");
  const meta = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(meta).toContain("/qrl/opengraph-image");

  // 6. Replay / live toggle sits in the footer; "what we do not claim" is on the page.
  await expect(page.locator("[data-mode-btn=replay]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("What this can't tell you")).toBeVisible();
});

test("unknown name: not in CoinGecko's map yet, with Try chips", async ({ page }) => {
  await page.goto("/zzqxwarbecknotacoin");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not in CoinGecko's map yet");
  await expect(page.locator("#verdict")).toContainText("That does not mean it is safe or unsafe. It means I have nothing to compare it with.");
  await expect(page.locator("#verdict [data-try] [data-chip=QRL]")).toBeVisible();
});

test("the box keeps capitals, an empty submit shows chips, the skip link lands on the verdict", async ({ page }) => {
  await page.goto("/");
  await search(page, "QrL");
  await expect(page).toHaveURL(/\/QrL$/);
  await expect(page.getByLabel("Coin, stock, mint or link")).toHaveValue("QrL");
  // after a full page load, wait until the box is live before using it
  await page.locator("form[role=search][data-ready]").waitFor();
  await page.getByLabel("Coin, stock, mint or link").fill("");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByLabel("Coin, stock, mint or link")).toBeFocused();
  await expect(page.locator("form [data-try]")).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await page.goto("/qrl");
  // the streamed verdict section replaces its placeholder; tab once the page has settled, as a person would
  await page.waitForLoadState("networkidle");
  await page.locator("#verdict").waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#verdict")).toBeFocused();
});

test("a lower-case DexScreener pair link resolves to its token", async ({ page }) => {
  await page.goto(`/?q=${encodeURIComponent("https://dexscreener.com/solana/dpkwjcr4dl4xsuck3osehenmcu9xpqiyzfnighkg3r6e")}`);
  await expect(page.locator("#focus [data-verdict=copy]").first()).toBeVisible();
  await expect(page.locator("[data-pasted=dexscreener]")).toContainText("You pasted a DexScreener link for 939jtYn2");
});

test("a query outside the recorded set says replay answers recorded queries only", async ({ page }) => {
  await page.goto("/bitcoin");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Replay answers the recorded queries only");
});

test("a pump.fun link resolves to its mint", async ({ page }) => {
  await page.goto(`/?q=${encodeURIComponent("https://pump.fun/coin/939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump")}`);
  await expect(page.locator("#focus [data-verdict=copy]").first()).toBeVisible();
});

test("the 3 Dec capture stays selectable", async ({ page }) => {
  await page.goto("/?snap=2026-12-03");
  await expect(page.locator("[data-banner]")).toContainText("Replay of data captured 3 Dec 2026, 20:49 WAT");
  await expect(page.locator("[data-thin]").first()).toContainText("$15.09M traded in 24h, pool holds 0.000000001 SOL");
});

// final fix 1: the proxy used to rewrite near misses and 0x text to the generic 404 before the page could answer
test("near-miss names and 0x text reach the page over HTTP (through the proxy)", async ({ request }) => {
  const typo = await request.get("/Anthropc");
  // a 404 status from the proxy rewrite is what made the deployed app show its generic 404 page instead
  expect(typo.status()).toBe(200);
  const html = await typo.text();
  expect(html).toContain("Did you mean");
  expect(html).toContain("Anthropic");
  // the generic 404 text also sits in the page's not-found boundary data, so look at the visible <h1>
  expect(html).toMatch(/<h1[^>]*>Did you mean /);
  const zero = await request.get("/0x1234");
  expect(zero.status()).toBe(200);
  const zhtml = await zero.text();
  expect(zhtml).toContain("That&#x27;s not a Solana address");
  expect(zhtml).toMatch(/<h1[^>]*>That&#x27;s not a Solana address/);
  // a name that is nothing like any coin is still the real 404
  const none = await request.get("/zzqxwarbecknotacoin");
  expect(none.status()).toBe(404);
});
