import { expect, test } from "@playwright/test";

/** At 390 px: one row of sample chips under the home box on every visit; long copy lists show the top 10 and "Show the other N". */
test("home shows the samples: QRL, TSLA, a mint, a tx and a Not sure example", async ({ page }) => {
  await page.goto("/");
  const row = page.locator("form [data-samples]");
  await expect(row).toBeVisible();
  for (const c of ["QRL", "TSLA", "mint", "tx", "unsure"]) await expect(row.locator(`[data-chip=${c}]`)).toHaveCount(1);
  // wraps cleanly: every chip sits fully inside the screen, none is cut off at an edge
  const box = page.viewportSize()!;
  const edges = await row.locator("[data-chip]").evaluateAll((els) => els.map((e) => ({ l: e.getBoundingClientRect().left, r: e.getBoundingClientRect().right })));
  for (const e of edges) {
    expect(e.l).toBeGreaterThanOrEqual(0);
    expect(e.r).toBeLessThanOrEqual(box.width);
  }
  await page.reload();
  await expect(page.locator("form [data-samples]")).toBeVisible();
});

test("the 'paste a mint' chip runs a pasted copy", async ({ page }) => {
  await page.goto("/");
  await page.locator("form [data-chip=mint]").click();
  await expect(page.locator("#focus h1")).toContainText("This mint is a copy", { timeout: 30_000 });
});

test("/qrl lists the top 10 copies, the rest behind 'Show the other N'", async ({ page }) => {
  await page.goto("/qrl");
  const copies = page.locator("section[aria-labelledby=copies-title]");
  await expect(copies).toBeVisible({ timeout: 30_000 });
  const n = Number(await page.locator("#count").getAttribute("data-count"));
  expect(n).toBeGreaterThan(5);
  const more = copies.locator("[data-group=more-copies] summary");
  await expect(more).toContainText(`(10 of ${n} shown)`);
  await expect(copies.locator("[data-group=more-copies]")).not.toHaveAttribute("open", "");
});
