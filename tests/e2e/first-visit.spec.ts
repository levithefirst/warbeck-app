import { expect, test } from "@playwright/test";

/** S10 at 390 px: chips on the first visit, not after; long copy lists show the top 10 and "Show the other N". */
test("first visit shows Try chips under the box, including a mint to paste; the next visit does not", async ({ page }) => {
  await page.goto("/");
  const chips = page.locator("form [data-try]");
  await expect(chips).toBeVisible();
  await expect(chips.locator("[data-chip=QRL]")).toBeVisible();
  await expect(chips.locator("[data-chip=mint]")).toHaveText("paste a mint");
  await page.reload();
  await expect(page.locator("form [data-try]")).toHaveCount(0);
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
