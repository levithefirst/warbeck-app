import { STAMP, shareProblems } from "./share-rules.mjs";
// Share surfaces answer the question on their own: for each name, the Blink and the page's og tags must carry
// a verdict sentence and a labelled read time, never "At least 0" and never a sentence that starts with ".".
// Usage: node scripts/check-share.mjs [BASE_URL] [name ...]   (or BASE_URL=... node scripts/check-share.mjs)
const BASE = (process.argv[2]?.startsWith("http") ? process.argv[2] : process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const names = process.argv.slice(process.argv[2]?.startsWith("http") ? 3 : 2);
const NAMES = names.length
  ? names
  : ["qrl", "tsla", "btc", "eth", "sol", "usdc", "usdt", "anthropic", "openai", "spacex", "microsoft", "aapl", "nvda", "gold", "spy", "pepe", "bonk", "wif", "trump", "jup", "ray", "pyth", "xrp", "doge", "bnb", "avax", "ton", "cosmos", "wbtc", "zzqqxxnotacoin"];
const meta = (html, prop) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`))?.[1]?.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&") ?? null;

let bad = 0;
console.log(`Base: ${BASE}`);
console.log("| Name | Blink title | Verdict sentence | Time | og:title | og:description | OK |");
console.log("|---|---|---|---|---|---|---|");
for (const q of NAMES) {
  const slug = encodeURIComponent(q);
  const problems = [];
  let b = {};
  let ogT = null;
  let ogD = null;
  try {
    b = await fetch(`${BASE}/api/actions/verdict/${slug}`).then((r) => r.json());
    const html = await fetch(`${BASE}/${slug}`).then((r) => r.text());
    ogT = meta(html, "og:title");
    ogD = meta(html, "og:description");
  } catch (e) {
    problems.push(e.message);
  }
  const d = b.description ?? "";
  problems.push(...shareProblems(b, ogT, ogD));
  if (problems.length) bad++;
  const cut = (s, n = 60) => (s ?? "-").replace(/\|/g, "/").slice(0, n);
  console.log(`| ${q} | ${cut(b.title, 50)} | ${cut(d, 70)} | ${d.match(STAMP)?.[0] ?? "-"} | ${cut(ogT, 40)} | ${cut(ogD, 50)} | ${problems.length ? problems.join(", ") : "yes"} |`);
}
console.log(bad ? `\n${bad} of ${NAMES.length} failed.` : `\nAll ${NAMES.length} share surfaces answer on their own.`);
process.exit(bad ? 1 : 0);
