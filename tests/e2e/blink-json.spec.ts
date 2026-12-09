import { expect, test } from "@playwright/test";

/** R19: the Blink's icon ends in .png and serves a PNG; the JSON endpoint for bots matches the page. */
test("Blink: OPTIONS and GET answer with CORS, icon is a .png that serves a PNG, nothing to sign", async ({ request }) => {
  const opt = await request.fetch("/api/actions/verdict/qrl", { method: "OPTIONS" });
  expect(opt.status()).toBe(200);
  expect(opt.headers()["access-control-allow-origin"]).toBe("*");
  const get = await request.get("/api/actions/verdict/qrl");
  expect(get.status()).toBe(200);
  expect(get.headers()["access-control-allow-origin"]).toBe("*");
  const b = await get.json();
  expect(b.disabled).toBe(true);
  expect(JSON.stringify(b)).not.toMatch(/transaction/i);
  const icon = new URL(b.icon);
  expect(icon.pathname).toMatch(/\.png$/);
  const img = await request.get(icon.pathname);
  expect(img.status()).toBe(200);
  expect(img.headers()["content-type"]).toBe("image/png");
  expect((await img.body()).subarray(1, 4).toString()).toBe("PNG");
});

test("GET /api/verdict/{q} returns the same read the page shows", async ({ page, request }) => {
  const opt = await request.fetch("/api/verdict/qrl", { method: "OPTIONS" });
  expect(opt.status()).toBe(200);
  const res = await request.get("/api/verdict/qrl");
  expect(res.status()).toBe(200);
  expect(res.headers()["access-control-allow-origin"]).toBe("*");
  const r = await res.json();
  expect(r.kind).toBe("asset");
  expect(r.headline.verdict).toBe("copy");
  await page.goto("/qrl");
  expect(await page.locator("#count").getAttribute("data-count")).toBe(String(r.counts.copyTokens));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`There's no real ${r.headline.vars.symbol} on Solana`);
});
