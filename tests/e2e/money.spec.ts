import { expect, test } from "@playwright/test";

/** S4 at 390 px: on /qrl the money card starts on the first screen, under the verdict. */
test("the busiest copy's money card is on the first screen of /qrl", async ({ page }) => {
  await page.goto("/qrl");
  const money = page.locator("[data-money]");
  await expect(money).toBeVisible({ timeout: 30_000 });
  await expect(money).toContainText(/really holds|could not read what its pool really holds/);
  const box = await money.boundingBox();
  expect(box!.y).toBeLessThan(844);
});
