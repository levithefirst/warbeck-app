import { expect, test } from "@playwright/test";

/** R20: the web manifest carries a share target, and a shared cashtag opens its verdict. */
test("manifest has share_target, and /?q=%24QRL opens the QRL verdict", async ({ page, request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m.share_target).toMatchObject({ action: "/paste", method: "GET", params: { text: "text", url: "url" } });
  await page.goto("/");
  expect(await page.locator('link[rel="manifest"]').getAttribute("href")).toContain("manifest.webmanifest");
  await page.goto("/?q=%24QRL");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("There's no real QRL on Solana");
  await page.goto("/?title=x&q=look%20at%20this%20https%3A%2F%2Fpump.fun%2Fcoin%2F939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump");
  await expect(page.locator("#verdict")).toBeVisible();
  await expect(page.locator("[data-pasted]")).toContainText("pump.fun");
});
