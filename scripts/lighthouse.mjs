// Lighthouse mobile run against a running server (default http://localhost:3210, replay mode).
// Usage: pnpm build && DATA_MODE=replay pnpm exec next start -p 3210 &  then  pnpm lighthouse [url...]
// Fails if any category is under 90.
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";

const urls = process.argv.slice(2).length ? process.argv.slice(2) : ["http://localhost:3210/", "http://localhost:3210/anthropic"];
const chromePath = process.env.CHROME_PATH || "/opt/pw-browsers/chromium";
const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"] });
let failed = false;
try {
  for (const url of urls) {
    const r = await lighthouse(url, { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance", "accessibility", "best-practices", "seo"], formFactor: "mobile" });
    const c = r.lhr.categories;
    const s = (k) => Math.round((c[k]?.score ?? 0) * 100);
    console.log(`${url}  performance ${s("performance")}  accessibility ${s("accessibility")}  best-practices ${s("best-practices")}  seo ${s("seo")}`);
    for (const [k, a] of Object.entries(r.lhr.audits)) {
      if (a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== "informative" && a.scoreDisplayMode !== "manual" && a.scoreDisplayMode !== "notApplicable")
        console.log(`   - ${k}: ${a.title}${a.displayValue ? ` (${a.displayValue})` : ""}`);
    }
    if (["performance", "accessibility", "best-practices", "seo"].some((k) => s(k) < 90)) failed = true;
  }
} finally {
  await chrome.kill();
}
process.exit(failed ? 1 : 0);
