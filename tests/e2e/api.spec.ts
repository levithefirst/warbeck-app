import { expect, test } from "@playwright/test";

/** S8: /api/verdict/{q} and /api/verdict?q= give the same answer, with CORS open. */
test("path form and query form agree", async ({ request }) => {
  for (const q of ["qrl", "anthropic"]) {
    const a = await request.get(`/api/verdict/${q}`);
    const b = await request.get(`/api/verdict?q=${q}`);
    expect(a.status()).toBe(200);
    expect(b.status()).toBe(200);
    expect(b.headers()["access-control-allow-origin"]).toBe("*");
    const [ja, jb] = [await a.json(), await b.json()];
    expect(jb.headline.text).toBe(ja.headline.text);
    expect(jb.count).toBe(ja.count);
    expect(jb.readAt).toBe(ja.readAt);
  }
  expect((await request.get("/api/verdict")).status()).toBe(400);
});
