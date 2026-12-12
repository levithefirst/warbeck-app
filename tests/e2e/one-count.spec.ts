import { expect, test } from "@playwright/test";

/** R6: the same integer and the same read time on /, /qrl, the share card and the Blink. */
test("one count everywhere: home, /qrl, share card, Blink", async ({ page, request }) => {
  await page.goto("/");
  const homeN = await page.locator("#count").getAttribute("data-count");
  const homeText = (await page.locator("#count").textContent()) ?? "";
  const stamp = homeText.match(/read (\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} WAT)/)?.[1];
  expect(homeN).toMatch(/^\d+$/);
  expect(stamp).toBeTruthy();

  await page.goto("/qrl");
  expect(await page.locator("#count").getAttribute("data-count")).toBe(homeN);
  await expect(page.locator("#count")).toContainText(`read ${stamp}`);

  const og = await request.get("/qrl/opengraph-image");
  expect(og.status()).toBe(200);
  const card = og.headers()["x-warbeck-card"];
  expect(card.startsWith(`n=${homeN}; u=`)).toBe(true);
  expect(card.endsWith(`; read=${stamp}`)).toBe(true);

  const blink = await request.get("/api/actions/verdict/qrl");
  const b = await blink.json();
  expect(b.description).toContain(`${homeN} copies found`);
  expect(b.description).toContain(stamp!);
  expect(b.links.actions[0].label).toBe("Open full verdict");
});

/** M4: the page wording comes from the payload. No "capped at" next to a different page number. */
test("pages are said once, from the payload, and match the API", async ({ page, request }) => {
  for (const q of ["qrl", "anthropic"]) {
    await page.goto(`/${q}`);
    const count = page.locator("#count");
    const pages = await count.locator("[data-pages]").textContent();
    const api = await (await request.get(`/api/verdict/${q}`)).json();
    expect(pages).toContain(api.pagesText);
    expect(await count.textContent()).not.toMatch(/capped at/i);
    for (const f of await page.locator("footer").allTextContents()) expect(f).not.toMatch(/\d+ pages per query/);
    expect(Number(await count.getAttribute("data-count"))).toBe(api.count);
  }
});
