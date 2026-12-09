import { expect, test } from "@playwright/test";

/**
 * M1 at 390 px: a pasted copy mint opens on what THAT mint is. The first card is the Copy verdict for the
 * pasted mint; the asset's own answer comes second. (Replay mode: a QRL copy from the recording. The Tether
 * copy F3sCvPfm is checked against a live server by scripts/check-paste.mjs.)
 */
test("a pasted copy mint: the first card says this mint is a copy, with the Copy badge", async ({ page }) => {
  await page.goto("/FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx");
  const first = page.locator("main section").first();
  await expect(first).toHaveAttribute("id", "focus");
  await expect(first).toHaveAttribute("data-verdict", "copy");
  await expect(first.locator("h1")).toHaveText("This mint is a copy. There is no real QRL on Solana.");
  await expect(first.locator("[data-verdict=copy]").first()).toBeVisible();
  // the first heading on the page is the pasted mint's verdict, not the asset's
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("#verdict h2#verdict-title")).toContainText("There's no real QRL on Solana");
  const box = await first.boundingBox();
  expect(box!.y).toBeLessThan(844);
});

test("the API, the card and the Blink carry the same sentence for a pasted mint", async ({ request }) => {
  const m = "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx";
  const api = await (await request.get(`/api/verdict/${m}`)).json();
  expect(api.headline.verdict).toBe("copy");
  expect(api.headline.text).toBe("This mint is a copy. There is no real QRL on Solana.");
  const blink = await (await request.get(`/api/actions/verdict/${m}`)).json();
  expect(blink.title).toBe(api.headline.text);
  expect(blink.label).toBe("Verdict: Copy");
});
