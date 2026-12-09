// Redesign screenshots: every page at 1440x900 and 390x844, light and dark, first screen and full page, from a
// running app in replay mode. Also checks what a stranger would notice first: no sideways scroll, no console
// errors, no broken images.
// Usage: node scripts/capture-site.mjs <set> [BASE_URL] [page ...]   (writes docs/redesign/<set>/)
//   pages: home tsla gold qrl anthropic mint tx wallet 404 notfound loading offline (default: all)
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [set = "after", base = process.env.BASE_URL ?? "http://localhost:3000", ...only] = process.argv.slice(2);
const BASE = base.replace(/\/$/, "");
const PAGES = {
  home: "/",
  tsla: "/tsla",
  gold: "/gold",
  qrl: "/qrl",
  anthropic: "/anthropic",
  mint: "/FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx",
  tx: "/tx/48KpNF3fVnJiuBnyYXyEGkct8vJKUCWGzyftUxwz6hypKJx4YmzDyCu4Frt1BMdRGCkoj7sXSfbvVJWAKQ1uZFPS",
  wallet: "/wallet/AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL",
  404: "/zzqxwarbecknotacoin",
  notfound: "/no/such/page",
  // states reached from /qrl: a search held mid-flight (the loading screen) and a search made offline
  loading: "/qrl",
  offline: "/qrl",
};
async function search(page, q) {
  await page.locator("form[role=search][data-ready]").waitFor();
  await page.getByLabel("Coin, stock, mint or link").fill(q);
  await page.getByRole("button", { name: "Check" }).click();
}
const STATES = {
  async loading(page) {
    await page.route(/\/USDC/, () => new Promise(() => {}));
    await search(page, "USDC");
    await page.locator("[data-loading], [data-progress]").first().waitFor({ timeout: 10_000 });
  },
  async offline(page, ctx) {
    await ctx.setOffline(true);
    await search(page, "BONK");
    await page.locator("[data-offline]").waitFor({ timeout: 10_000 });
  },
};
const names = only.length ? only : Object.keys(PAGES);
const OUT = `docs/redesign/${set}`;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
let problems = 0;
for (const [w, h] of [[1440, 900], [390, 844]]) {
  for (const theme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript((t) => localStorage.setItem("wb-theme", t), theme);
    for (const name of names) {
      const page = await ctx.newPage();
      const errors = [];
      // the not-found page answers 404 on purpose; the browser logs that as a failed resource
      page.on("console", (m) => m.type() === "error" && !((name === "404" || name === "notfound") && /status of 404/.test(m.text())) && !(name === "offline" && /ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(m.text())) && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`${BASE}${PAGES[name]}`, { waitUntil: "networkidle", timeout: 90_000 });
      await page.locator("#count, [data-state], #verdict, main").first().waitFor({ timeout: 60_000 });
      if (STATES[name]) await STATES[name](page, ctx);
      await page.waitForTimeout(600);
      const shot = `${OUT}/${name}-${w}-${theme}`;
      await page.screenshot({ path: `${shot}-first.jpg`, type: "jpeg", quality: 82 });
      // walk down so scroll reveals run, then back up for the full page
      const H = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H; y += h / 2) await page.evaluate((y) => window.scrollTo(0, y), y), await page.waitForTimeout(60);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${shot}-full.jpg`, type: "jpeg", quality: 78, fullPage: true });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const broken = await page.evaluate(() => Array.from(document.images).filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src));
      const bad = [over > 0 ? `sideways scroll ${over}px` : "", broken.length ? `broken images ${broken.join(" ")}` : "", errors.length ? `console: ${errors.join(" | ").slice(0, 300)}` : ""].filter(Boolean);
      if (bad.length) problems++;
      console.log(`${shot}  ${bad.length ? bad.join("; ") : "ok"}`);
      if (name === "offline") await ctx.setOffline(false);
      await page.close();
    }
    await ctx.close();
  }
}
await browser.close();
process.exit(problems ? 1 : 0);
