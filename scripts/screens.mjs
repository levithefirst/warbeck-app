// Takes the four README screenshots at 390 px from a running app. QRL, the pasted copy and the "Did I buy the
// real one?" tx check come from the recorded replay so they never change; Tesla is not in the recordings, so it
// is read live and the page shows its read time.
// Usage: node scripts/screens.mjs [BASE_URL]   (start the app first: pnpm build && pnpm start)
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const BASE = (process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = "docs/screens";
const SHOTS = [
  ["qrl.png", "/qrl?mode=replay"],
  ["pasted-copy.png", "/FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx?mode=replay"],
  ["tsla.png", "/tsla?mode=live"],
  ["tx.png", "/tx/34mgmnneb4x5ZswW4dREg1xaxZmWowHjqYAg8KW2QFFw4w5cbSPM9irf7G2zzDgHmJZpjKGrNzZACd4jbygmjEoW?mode=replay"],
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
for (const [file, path] of SHOTS) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.locator("#count, [data-state], [data-tx]").first().waitFor({ timeout: 60_000 });
  await page.screenshot({ path: `${OUT}/${file}`, fullPage: false });
  console.log(`${OUT}/${file}  <- ${path}`);
}
await browser.close();
